#!/usr/bin/env bash
set -euo pipefail

ISSUE_NUMBER="$1"
TITLE="$2"
REPO="${REPO:-}"

# Allow nested claude invocation
unset CLAUDECODE 2>/dev/null || true

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Determine repo name
if [ -n "$REPO" ]; then
  REPO_NAME="${REPO##*/}"
else
  REPO_NAME=$(grep 'repo:' "$PROJECT_ROOT/config.yaml" | head -1 | awk '{print $2}' | tr -d '"')
  REPO_NAME="${REPO_NAME##*/}"
fi

# Derive names (same logic as plan-ticket.sh)
CHANGE_NAME=$(echo "$TITLE" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9 ]//g' | tr ' ' '-' | sed 's/--*/-/g' | sed 's/^-//;s/-$//')
CHANGE_NAME="issue-${ISSUE_NUMBER}-${CHANGE_NAME}"
BRANCH_NAME="automation/${CHANGE_NAME}"
WORKTREE_DIR="$PROJECT_ROOT/work/worktrees/${CHANGE_NAME}"

if [ ! -d "$WORKTREE_DIR" ]; then
  echo '{"status": "error", "error": "Worktree not found. Run planning first."}'
  exit 1
fi

cd "$WORKTREE_DIR"
git pull 2>&1 >&2 || true

# Run Claude Code headless with /opsx:apply
PROMPT="Before implementing anything: 1) Check for project-specific rules such as linters, formatters, code style configs (e.g. ESLint, Prettier, Checkstyle, ktlint, etc.) and note them. Also check CI/CD workflow files (e.g. .github/workflows/, Makefile, build scripts) for any lint, format, or quality check steps — these indicate which tools the project enforces. 2) Run all existing tests (unit tests, integration tests) and make sure they pass. Note the results. Then proceed with: /opsx:apply ${CHANGE_NAME} — After completing all tasks: 1) Run the full test suite again and ensure all tests still pass. 2) Run any linters/formatters found in the project config or CI/CD pipelines and fix all violations. Fix any test or lint failures before finishing."
echo "Starting Claude Code implementation..." >&2
RESULT=$("$SCRIPT_DIR/claude-stream.sh" "$PROMPT") || true
echo "Implementation finished." >&2

# Commit implementation before verify
git add -A 2>&1 >&2
git commit -m "impl: implement #${ISSUE_NUMBER} — ${TITLE}" 2>&1 >&2 || true

# Verify implementation — retry up to 2 times if issues found
MAX_VERIFY_ATTEMPTS=2
for attempt in $(seq 1 $MAX_VERIFY_ATTEMPTS); do
  echo "Verifying implementation (attempt ${attempt}/${MAX_VERIFY_ATTEMPTS})..." >&2
  VERIFY_RESULT=$("$SCRIPT_DIR/claude-stream.sh" "/opsx:verify ${CHANGE_NAME}") || true
  echo "Verification finished." >&2

  # Check if verify found issues (look for files changed)
  if git diff --quiet && git diff --cached --quiet; then
    echo "Verification passed — no fixes needed." >&2
    break
  else
    echo "Verification found issues — committing fixes..." >&2
    git add -A 2>&1 >&2
    git commit -m "fix: verification fixes for #${ISSUE_NUMBER} — ${TITLE} (attempt ${attempt})" 2>&1 >&2 || true
  fi
done

# Archive the change
echo "Archiving change..." >&2
"$SCRIPT_DIR/claude-stream.sh" "/opsx:archive ${CHANGE_NAME}" >/dev/null || true
if ! git diff --quiet || ! git diff --cached --quiet; then
  git add -A 2>&1 >&2
  git commit -m "chore: archive openspec change for #${ISSUE_NUMBER}" 2>&1 >&2 || true
fi
echo "Archive complete." >&2

# Push and mark PR as ready for review
git push 2>&1 >&2 || true
gh pr ready "$BRANCH_NAME" --repo "$REPO" 2>&1 >&2 || true

# Get PR URL
PR_URL=$(gh pr view "$BRANCH_NAME" --repo "$REPO" --json url --jq '.url' 2>/dev/null) || true

# Build summary from implementation + verify results
FULL_OUTPUT="${RESULT}

--- Verification ---
${VERIFY_RESULT:-no verification output}"
SUMMARY="${FULL_OUTPUT: -3000}"

if [ -n "$PR_URL" ]; then
  jq -n --arg url "$PR_URL" --arg summary "$SUMMARY" '{"status": "success", "pr_url": $url, "summary": $summary}'
else
  jq -n --arg output "${RESULT:0:2000}" '{"status": "error", "error": "Implementation ran but could not find PR", "output": $output}'
fi
