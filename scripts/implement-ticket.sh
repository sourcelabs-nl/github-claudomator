#!/usr/bin/env bash
set -euo pipefail

export ISSUE_NUMBER="$1"
TITLE="$2"
INSTRUCTIONS="${3:-}"
REPO="${REPO:-}"
ASSESSMENT_SUMMARY="${ASSESSMENT_SUMMARY:-}"

# Allow nested claude invocation
unset CLAUDECODE 2>/dev/null || true

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
source "$SCRIPT_DIR/common.sh"

resolve_repo_name
derive_names
export DOCKER_CONTAINER_NAME
DOCKER_CONTAINER_NAME=$(docker_container_name)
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
  if [ ! -d "$WORK_DIR" ]; then
    echo '{"status": "error", "error": "Target repo not cloned. Run planning first."}'
    exit 1
  fi
  cd "$WORK_DIR"
  git fetch origin --prune 2>&1 >&2
  resolve_default_branch
  # Clean up stale worktree/branch refs
  git worktree prune 2>&1 >&2 || true
  git branch -D "$BRANCH_NAME" 2>&1 >&2 || true
  mkdir -p "$PROJECT_ROOT/work/worktrees"
  if git rev-parse --verify "origin/${BRANCH_NAME}" >/dev/null 2>&1; then
    echo "Recreating worktree from remote branch..." >&2
    # Collect commits unique to the remote branch that reference this issue
    OWN_COMMITS=$(git log --reverse --pretty=format:"%H" "origin/${DEFAULT_BRANCH}..origin/${BRANCH_NAME}" \
      | while read sha; do
          msg=$(git log -1 --pretty=format:"%s" "$sha")
          if echo "$msg" | grep -qE "#${ISSUE_NUMBER}|${CHANGE_NAME}|openspec|chore:"; then
            echo "$sha"
          fi
        done) || true
    # Create worktree from clean main
    git worktree add -b "$BRANCH_NAME" "$WORKTREE_DIR" "origin/${DEFAULT_BRANCH}" 2>&1 >&2
    # Cherry-pick relevant commits
    if [ -n "$OWN_COMMITS" ]; then
      cd "$WORKTREE_DIR"
      echo "$OWN_COMMITS" | while read sha; do
        echo "Cherry-picking $(git log -1 --oneline "$sha")..." >&2
        git cherry-pick "$sha" 2>&1 >&2
      done
    fi
  else
    # Direct implementation — create fresh branch from default branch
    echo "Creating fresh worktree from default branch..." >&2
    git worktree add "$WORKTREE_DIR" -b "$BRANCH_NAME" "origin/${DEFAULT_BRANCH}" 2>&1 >&2
  fi
fi

cd "$WORKTREE_DIR"

# Clean up any leftover unstaged changes from previous runs (build artifacts, generated files, etc.)
# This is safe: on first run the worktree is fresh; on retry, previous changes were already committed.
git checkout -- . 2>&1 >&2 || true
git clean -fd 2>&1 >&2 || true

# Rebase onto latest main so implementation is based on current code
sync_with_main

# Run Claude Code headless with /openspec-apply-change
# Ensure we're in the worktree for all claude and git operations
cd "$WORKTREE_DIR"
echo "Working directory: $(pwd)" >&2

INSTRUCTIONS_BLOCK=""
if [ -n "$INSTRUCTIONS" ]; then
  INSTRUCTIONS_BLOCK="ADDITIONAL INSTRUCTIONS FROM THE USER — follow these carefully: ${INSTRUCTIONS}

"
fi

# Determine if this is a direct implementation (from assessment, no OpenSpec artifacts)
DIRECT_IMPL=false
if [ -n "$ASSESSMENT_SUMMARY" ]; then
  DIRECT_IMPL=true
fi

# Provision hooks and OpenSpec skills into the worktree
ensure_worktree_hooks
if [ "$DIRECT_IMPL" = false ]; then
  ensure_worktree_openspec_skills
fi

QUALITY_CHECKS="Before implementing anything: 1) Check for project-specific code quality rules. Look in: build config files (pom.xml for Maven plugins like ktlint-maven-plugin, checkstyle, spotless; build.gradle for similar), standalone config files (.editorconfig, .eslintrc, .prettierrc, ktlint configs), and CI/CD workflows (.github/workflows/, Makefile). Run any lint/format check commands you find (e.g. 'mvn ktlint:check', 'mvn checkstyle:check', 'npm run lint') to understand the current rules and ensure they pass. Note which tools are enforced. 2) Run all existing tests (unit tests, integration tests) and make sure they pass. Note the results."
QUALITY_SUFFIX="After completing all changes: 1) Run the full test suite again and ensure all tests still pass. 2) Run ALL lint/format checks you identified earlier and fix every violation. This is critical — the build WILL fail if lint checks don't pass. Fix any test or lint failures before finishing. CRITICAL: You MUST NOT finish with broken tests or non-compiling code. If tests fail or the code does not compile, keep fixing until everything passes. Do not stop and report success while there are compilation errors or test failures — iterate until the build is fully green."
DIRECT_QUALITY_SUFFIX="After completing all changes: If you changed application code (source files, not just config/docs), run the project's compile, test, and lint commands as described in CLAUDE.md or the build config. Fix any failures you introduced. If no application code was changed, skip these checks."

if [ "$DIRECT_IMPL" = true ]; then
  PROMPT="${INSTRUCTIONS_BLOCK}Implement the following change. Do NOT expand scope beyond what is described.

${ASSESSMENT_SUMMARY}

${DIRECT_QUALITY_SUFFIX}"
else
  PROMPT="${INSTRUCTIONS_BLOCK}${QUALITY_CHECKS} Then proceed with: /openspec-apply-change ${CHANGE_NAME} — ${QUALITY_SUFFIX}"
fi
MAX_IMPL_ATTEMPTS=$(grep 'max_impl_attempts:' "$PROJECT_ROOT/config.yaml" | head -1 | awk '{print $2}')
MAX_IMPL_ATTEMPTS="${MAX_IMPL_ATTEMPTS:-3}"
for impl_attempt in $(seq 1 $MAX_IMPL_ATTEMPTS); do
  echo "Starting Claude Code implementation (attempt ${impl_attempt}/${MAX_IMPL_ATTEMPTS})..." >&2
  RESULT=$(cd "$WORKTREE_DIR" && USER_INSTRUCTIONS="$INSTRUCTIONS" "$SCRIPT_DIR/claude-stream.sh" "$PROMPT") || true
  echo "Implementation finished (attempt ${impl_attempt}/${MAX_IMPL_ATTEMPTS})." >&2

  # Check if any files were changed — if so, implementation produced output
  cd "$WORKTREE_DIR"
  if ! git diff --quiet || ! git diff --cached --quiet || [ -n "$(git ls-files --others --exclude-standard)" ]; then
    break
  fi

  if [ "$impl_attempt" -lt "$MAX_IMPL_ATTEMPTS" ]; then
    echo "No changes detected — retrying implementation..." >&2
  else
    echo "No changes detected after ${MAX_IMPL_ATTEMPTS} attempts." >&2
  fi
done

# Commit implementation before verify (ensure we're still in worktree)
cd "$WORKTREE_DIR"
git add -A 2>&1 >&2
git commit -m "impl: implement #${ISSUE_NUMBER} — ${TITLE}" 2>&1 >&2 || true

# Verify and archive — only for OpenSpec-based implementation
if [ "$DIRECT_IMPL" = false ]; then
  # Verify implementation — retry up to 2 times if issues found
  MAX_VERIFY_ATTEMPTS=$(grep 'max_verify_attempts:' "$PROJECT_ROOT/config.yaml" | head -1 | awk '{print $2}')
  MAX_VERIFY_ATTEMPTS="${MAX_VERIFY_ATTEMPTS:-2}"
  for attempt in $(seq 1 $MAX_VERIFY_ATTEMPTS); do
    echo "Verifying implementation (attempt ${attempt}/${MAX_VERIFY_ATTEMPTS})..." >&2
    cd "$WORKTREE_DIR"
    VERIFY_RESULT=$("$SCRIPT_DIR/claude-stream.sh" "When verifying, fix ALL issues you find — including minor, cosmetic, and non-blocking ones (e.g. misleading translation keys, naming inconsistencies, missing edge cases). Do not leave suggestions for later. /openspec-verify-change ${CHANGE_NAME}") || true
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

  # Sync delta specs to main specs
  cd "$WORKTREE_DIR"
  echo "Syncing specs..." >&2
  "$SCRIPT_DIR/claude-stream.sh" "/openspec-sync-specs ${CHANGE_NAME}" >/dev/null || true
  if ! git diff --quiet || ! git diff --cached --quiet; then
    git add -A 2>&1 >&2
    git commit -m "chore: sync openspec specs for #${ISSUE_NUMBER}" 2>&1 >&2 || true
  fi
  echo "Spec sync complete." >&2

  # Archive the change
  cd "$WORKTREE_DIR"
  echo "Archiving change..." >&2
  "$SCRIPT_DIR/claude-stream.sh" "/openspec-archive-change ${CHANGE_NAME}" >/dev/null || true
  if ! git diff --quiet || ! git diff --cached --quiet; then
    git add -A 2>&1 >&2
    git commit -m "chore: archive openspec change for #${ISSUE_NUMBER}" 2>&1 >&2 || true
  fi
  echo "Archive complete." >&2
else
  echo "Direct implementation — skipping verify and archive." >&2
fi

# Push and create/update PR
cd "$WORKTREE_DIR"
if ! git pull --rebase 2>&1 >&2; then
  echo "ERROR: git pull --rebase failed — aborting rebase" >&2
  git rebase --abort 2>&1 >&2 || true
fi
validate_branch_commits "$ISSUE_NUMBER"
git push -u origin "$BRANCH_NAME" 2>&1 >&2 || true

# Check if PR exists; if not (direct implementation), create one
PR_URL=$(gh pr view "$BRANCH_NAME" --repo "$REPO" --json url,state --jq 'select(.state == "OPEN") | .url' 2>/dev/null) || true
if [ -z "$PR_URL" ]; then
  echo "Creating PR..." >&2
  PR_URL=$(gh pr create --repo "$REPO" --head "$BRANCH_NAME" --title "impl: implement #${ISSUE_NUMBER} — ${TITLE}" --body "Automated implementation for #${ISSUE_NUMBER}" 2>/dev/null | tail -1) || true
else
  gh pr ready "$BRANCH_NAME" --repo "$REPO" 2>&1 >&2 || true
fi

# Build summary from implementation + verify results
if [ "$DIRECT_IMPL" = false ]; then
  FULL_OUTPUT="${RESULT}

--- Verification ---
${VERIFY_RESULT:-no verification output}"
else
  FULL_OUTPUT="${RESULT}"
fi
SUMMARY="${FULL_OUTPUT: -3000}"

if [ -n "$PR_URL" ]; then
  jq -n --arg url "$PR_URL" --arg summary "$SUMMARY" '{"status": "success", "pr_url": $url, "summary": $summary}'
else
  jq -n --arg output "${RESULT:0:2000}" '{"status": "error", "error": "Implementation ran but could not find PR", "output": $output}'
fi
