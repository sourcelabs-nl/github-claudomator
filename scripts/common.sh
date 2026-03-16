#!/usr/bin/env bash
# Shared helpers for pipeline scripts.
# Source this file: source "$(dirname "$0")/common.sh"

# Resolve the repo name from REPO env var or config.yaml.
# Sets: REPO_NAME
resolve_repo_name() {
  if [ -n "${REPO:-}" ]; then
    REPO_NAME="${REPO##*/}"
  else
    REPO_NAME=$(grep '^\s*repo:' "$PROJECT_ROOT/config.yaml" | head -1 | awk '{print $2}' | tr -d '"')
    REPO_NAME="${REPO_NAME##*/}"
  fi
}

# Derive change name, branch name, and worktree directory from issue number and title.
# Requires: ISSUE_NUMBER, TITLE, PROJECT_ROOT
# Sets: CHANGE_NAME, BRANCH_NAME, WORKTREE_DIR
derive_names() {
  CHANGE_NAME=$(echo "$TITLE" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9 ]//g' | tr ' ' '-' | sed 's/--*/-/g' | sed 's/^-//;s/-$//')
  CHANGE_NAME="issue-${ISSUE_NUMBER}-${CHANGE_NAME}"
  BRANCH_NAME="automation/${CHANGE_NAME}"
  WORKTREE_DIR="$PROJECT_ROOT/work/worktrees/${CHANGE_NAME}"
}

# Rebase the current worktree onto the latest default branch from origin.
# Must be called from inside the worktree (after cd "$WORKTREE_DIR").
# Requires: WORK_DIR to be set (the bare/main clone).
sync_with_main() {
  local default_branch
  default_branch=$(git -C "$WORK_DIR" symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@' || echo "main")
  echo "Syncing worktree with origin/${default_branch}..." >&2
  git fetch origin --prune 2>&1 >&2
  git rebase "origin/${default_branch}" 2>&1 >&2
}
