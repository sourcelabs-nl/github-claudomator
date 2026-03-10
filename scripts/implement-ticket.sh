#!/usr/bin/env bash
set -euo pipefail

ISSUE_NUMBER="$1"
TITLE="$2"
INSTRUCTIONS="${3:-}"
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

# Determine repo work directory
if [ -n "$REPO" ]; then
  REPO_NAME="${REPO##*/}"
else
  REPO_NAME=$(grep 'repo:' "$PROJECT_ROOT/config.yaml" | head -1 | awk '{print $2}' | tr -d '"')
  REPO_NAME="${REPO_NAME##*/}"
fi
WORK_DIR="$PROJECT_ROOT/work/$REPO_NAME"

# Recreate worktree if missing or invalid
NEEDS_RECREATE=false
if [ ! -d "$WORKTREE_DIR" ]; then
  NEEDS_RECREATE=true
elif ! (cd "$WORKTREE_DIR" && git rev-parse --is-inside-work-tree >/dev/null 2>&1); then
  NEEDS_RECREATE=true
  rm -rf "$WORKTREE_DIR"
elif [ "$(cd "$WORKTREE_DIR" && basename "$(git rev-parse --show-toplevel 2>/dev/null)")" = "automation" ]; then
  NEEDS_RECREATE=true
  rm -rf "$WORKTREE_DIR"
fi

if [ "$NEEDS_RECREATE" = true ]; then
  echo "Recreating worktree from remote branch..." >&2
  if [ ! -d "$WORK_DIR" ]; then
    echo '{"status": "error", "error": "Target repo not cloned. Run planning first."}'
    exit 1
  fi
  cd "$WORK_DIR"
  git fetch origin --prune 2>&1 >&2
  if ! git rev-parse --verify "origin/${BRANCH_NAME}" >/dev/null 2>&1; then
    echo '{"status": "error", "error": "Remote branch not found. Run planning first."}'
    exit 1
  fi
  # Clean up stale worktree/branch refs
  git worktree prune 2>&1 >&2 || true
  git branch -D "$BRANCH_NAME" 2>&1 >&2 || true
  mkdir -p "$PROJECT_ROOT/work/worktrees"
  git worktree add "$WORKTREE_DIR" -b "$BRANCH_NAME" "origin/${BRANCH_NAME}" 2>&1 >&2
fi

cd "$WORKTREE_DIR"
git pull 2>&1 >&2 || true

# Run Claude Code headless with /opsx:apply
# Ensure we're in the worktree for all claude and git operations
cd "$WORKTREE_DIR"
echo "Working directory: $(pwd)" >&2

INSTRUCTIONS_BLOCK=""
if [ -n "$INSTRUCTIONS" ]; then
  INSTRUCTIONS_BLOCK="ADDITIONAL INSTRUCTIONS FROM THE USER — follow these carefully: ${INSTRUCTIONS}

"
fi

PROMPT="${INSTRUCTIONS_BLOCK}IMPORTANT: You are running inside a sandbox. NEVER attempt to disable or bypass the sandbox. If a command fails due to sandbox restrictions, report the failure — do not work around it by disabling security measures. Before implementing anything: 1) Check for project-specific code quality rules. Look in: build config files (pom.xml for Maven plugins like ktlint-maven-plugin, checkstyle, spotless; build.gradle for similar), standalone config files (.editorconfig, .eslintrc, .prettierrc, ktlint configs), and CI/CD workflows (.github/workflows/, Makefile). Run any lint/format check commands you find (e.g. 'mvn ktlint:check', 'mvn checkstyle:check', 'npm run lint') to understand the current rules and ensure they pass. Note which tools are enforced. 2) Run all existing tests (unit tests, integration tests) and make sure they pass. Note the results. Then proceed with: /opsx:apply ${CHANGE_NAME} — After completing all tasks: 1) Run the full test suite again and ensure all tests still pass. 2) Run ALL lint/format checks you identified earlier and fix every violation. This is critical — the build WILL fail if lint checks don't pass. Fix any test or lint failures before finishing."
echo "Starting Claude Code implementation..." >&2
RESULT=$(cd "$WORKTREE_DIR" && "$SCRIPT_DIR/claude-stream.sh" "$PROMPT") || true
echo "Implementation finished." >&2

# Commit implementation before verify (ensure we're still in worktree)
cd "$WORKTREE_DIR"
git add -A 2>&1 >&2
git commit -m "impl: implement #${ISSUE_NUMBER} — ${TITLE}" 2>&1 >&2 || true

# Verify implementation — retry up to 2 times if issues found
MAX_VERIFY_ATTEMPTS=2
for attempt in $(seq 1 $MAX_VERIFY_ATTEMPTS); do
  echo "Verifying implementation (attempt ${attempt}/${MAX_VERIFY_ATTEMPTS})..." >&2
  cd "$WORKTREE_DIR"
  VERIFY_RESULT=$("$SCRIPT_DIR/claude-stream.sh" "IMPORTANT: You are running inside a sandbox. NEVER attempt to disable or bypass the sandbox. If a command fails due to sandbox restrictions, report the failure — do not work around it by disabling security measures. When verifying, fix ALL issues you find — including minor, cosmetic, and non-blocking ones (e.g. misleading translation keys, naming inconsistencies, missing edge cases). Do not leave suggestions for later. /opsx:verify ${CHANGE_NAME}") || true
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
cd "$WORKTREE_DIR"
echo "Archiving change..." >&2
"$SCRIPT_DIR/claude-stream.sh" "IMPORTANT: You are running inside a sandbox. NEVER attempt to disable or bypass the sandbox. /opsx:archive ${CHANGE_NAME}" >/dev/null || true
if ! git diff --quiet || ! git diff --cached --quiet; then
  git add -A 2>&1 >&2
  git commit -m "chore: archive openspec change for #${ISSUE_NUMBER}" 2>&1 >&2 || true
fi
echo "Archive complete." >&2

# Push and mark PR as ready for review
cd "$WORKTREE_DIR"
git pull --rebase 2>&1 >&2 || true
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
