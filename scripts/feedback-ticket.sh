#!/usr/bin/env bash
set -euo pipefail

export ISSUE_NUMBER="$1"
TITLE="$2"
FEEDBACK="$3"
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
WORK_DIR="$PROJECT_ROOT/work/$REPO_NAME"

# The worktree must already exist — feedback only makes sense on an active ticket
if [ ! -d "$WORKTREE_DIR" ] || ! (cd "$WORKTREE_DIR" && git rev-parse --is-inside-work-tree >/dev/null 2>&1); then
  echo '{"status": "error", "error": "No worktree found for this ticket. Feedback requires an active worktree."}'
  exit 1
fi

cd "$WORKTREE_DIR"
ensure_worktree_hooks

echo "Running Claude with user feedback in worktree: $(pwd)" >&2

RESULT=$("$SCRIPT_DIR/claude-stream.sh" "$FEEDBACK") || true

# Commit any changes Claude made
cd "$WORKTREE_DIR"
if ! git diff --quiet || ! git diff --cached --quiet || [ -n "$(git ls-files --others --exclude-standard)" ]; then
  git add -A 2>&1 >&2
  git commit -m "feedback: apply user feedback for #${ISSUE_NUMBER} — ${TITLE}" 2>&1 >&2 || true
  git push 2>&1 >&2 || true
  echo '{"status": "success", "changes": true}'
else
  echo '{"status": "success", "changes": false}'
fi
