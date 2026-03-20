#!/usr/bin/env bash
set -euo pipefail

export ISSUE_NUMBER="$1"
TITLE="$2"
INSTRUCTIONS="$3"
REPO="${REPO:-}"

# Allow nested claude invocation
unset CLAUDECODE 2>/dev/null || true

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
source "$SCRIPT_DIR/common.sh"

resolve_repo_name
derive_names
export DOCKER_CONTAINER_NAME
DOCKER_CONTAINER_NAME=$(docker_container_name)

# Validate worktree exists
if [ ! -d "$WORKTREE_DIR" ]; then
  jq -n '{"status": "error", "error": "Worktree does not exist. Use Restart Implement to start fresh."}'
  exit 1
fi

if ! (cd "$WORKTREE_DIR" && git rev-parse --is-inside-work-tree >/dev/null 2>&1); then
  jq -n '{"status": "error", "error": "Worktree is invalid. Use Restart Implement to start fresh."}'
  exit 1
fi

cd "$WORKTREE_DIR"
ensure_worktree_hooks

# Run Claude with just the instruction — no quality checks, no structured flow
PROMPT="You are working on an existing implementation for issue #${ISSUE_NUMBER}: ${TITLE}.

The user has given you the following instruction to apply to the current codebase:

${INSTRUCTIONS}

Apply the instruction carefully. Make minimal, focused changes. Commit your work when done."

echo "Running instruction in worktree: $(pwd)" >&2
RESULT=$(cd "$WORKTREE_DIR" && "$SCRIPT_DIR/claude-stream.sh" "$PROMPT") || true

# Commit any changes
cd "$WORKTREE_DIR"
if ! git diff --quiet || ! git diff --cached --quiet || [ -n "$(git ls-files --others --exclude-standard)" ]; then
  git add -A 2>&1 >&2
  git commit -m "fix: apply instruction for #${ISSUE_NUMBER} — ${TITLE}" 2>&1 >&2 || true
fi

# Push
git push 2>&1 >&2 || true

# Build summary
SUMMARY="${RESULT: -3000}"
PR_URL=$(gh pr view "$BRANCH_NAME" --repo "$REPO" --json url --jq '.url' 2>/dev/null) || true

if [ -n "$PR_URL" ]; then
  jq -n --arg url "$PR_URL" --arg summary "$SUMMARY" '{"status": "success", "pr_url": $url, "summary": $summary}'
else
  jq -n --arg summary "$SUMMARY" '{"status": "success", "summary": $summary}'
fi
