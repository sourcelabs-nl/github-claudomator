#!/usr/bin/env bash
set -euo pipefail

export ISSUE_NUMBER="$1"
TITLE="$2"
REPO="${REPO:-}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
source "$SCRIPT_DIR/common.sh"

resolve_repo_name
derive_names
WORK_DIR="$PROJECT_ROOT/work/$REPO_NAME"

# Remove persistent Docker container (safe no-op if not using Docker or container doesn't exist)
remove_docker_container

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

# Close existing PR and delete remote branch
if [ -n "$REPO" ] && [ -d "$WORK_DIR" ]; then
  cd "$WORK_DIR"
  git fetch origin 2>&1 >&2 || true

  # Close the PR if one exists for this branch
  if gh pr view "$BRANCH_NAME" --repo "$REPO" >/dev/null 2>&1; then
    echo "Closing existing PR for ${BRANCH_NAME}..." >&2
    gh pr close "$BRANCH_NAME" --repo "$REPO" 2>&1 >&2 || true
  fi

  # Delete the remote branch
  if git rev-parse --verify "origin/${BRANCH_NAME}" >/dev/null 2>&1; then
    echo "Deleting remote branch ${BRANCH_NAME}..." >&2
    git push origin --delete "$BRANCH_NAME" 2>&1 >&2 || true
  fi
fi

echo "Cleanup complete for issue #${ISSUE_NUMBER}" >&2
jq -n '{"status": "success"}'
