#!/usr/bin/env bash
set -euo pipefail

ISSUE_NUMBER="$1"
TITLE="$2"
REPO="${REPO:-}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
source "$SCRIPT_DIR/common.sh"

resolve_repo_name
derive_names
WORK_DIR="$PROJECT_ROOT/work/$REPO_NAME"

# Remove worktree
if [ -d "$WORKTREE_DIR" ]; then
  echo "Removing worktree ${WORKTREE_DIR}..." >&2
  cd "$WORK_DIR" 2>/dev/null || true
  git worktree remove "$WORKTREE_DIR" --force 2>&1 >&2 || rm -rf "$WORKTREE_DIR"
fi

# Delete local branch
if [ -d "$WORK_DIR" ]; then
  cd "$WORK_DIR"
  git branch -D "$BRANCH_NAME" 2>&1 >&2 || true
fi

# Check if remote branch exists and warn
REMOTE_BRANCH_EXISTS=""
if [ -n "$REPO" ] && [ -d "$WORK_DIR" ]; then
  cd "$WORK_DIR"
  git fetch origin 2>&1 >&2 || true
  if git rev-parse --verify "origin/${BRANCH_NAME}" >/dev/null 2>&1; then
    REMOTE_BRANCH_EXISTS="true"
  fi
fi

echo "Cleanup complete for issue #${ISSUE_NUMBER}" >&2
if [ "$REMOTE_BRANCH_EXISTS" = "true" ]; then
  jq -n --arg branch "$BRANCH_NAME" '{"status": "success", "warning": ("Remote branch still exists: " + $branch + ". Delete it manually on GitHub before restarting planning.")}'
else
  jq -n '{"status": "success"}'
fi
