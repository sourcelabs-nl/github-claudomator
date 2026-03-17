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

# Ensure the worktree's .claude/settings.json has sandbox network config
# so the nested Claude process can reach npm/maven registries.
# Must be called after WORKTREE_DIR is set.
ensure_worktree_sandbox_network() {
  local settings_file="$WORKTREE_DIR/.claude/settings.json"
  local automation_settings="$PROJECT_ROOT/.claude/settings.local.json"

  # Read allowed domains from the automation project settings
  local domains
  domains=$(jq -r '.sandbox.network.allowedDomains // empty' "$automation_settings" 2>/dev/null) || true
  if [ -z "$domains" ]; then
    return
  fi

  # Read allowed write paths from the automation project settings
  local write_paths
  write_paths=$(jq -r '.sandbox.filesystem.allowWrite // empty' "$automation_settings" 2>/dev/null) || true

  mkdir -p "$WORKTREE_DIR/.claude"

  if [ -f "$settings_file" ]; then
    # Merge sandbox config into existing settings
    local updated
    updated=$(jq --argjson domains "$domains" --argjson paths "${write_paths:-[]}" '
      .sandbox.enabled = true |
      .sandbox.autoAllowBashIfSandboxed = true |
      .sandbox.network.allowedDomains = $domains |
      if $paths | length > 0 then .sandbox.filesystem.allowWrite = $paths else . end
    ' "$settings_file") || true
    if [ -n "$updated" ]; then
      echo "$updated" > "$settings_file"
    fi
  else
    # Create settings with sandbox config
    jq -n --argjson domains "$domains" --argjson paths "${write_paths:-[]}" '
      {sandbox: {enabled: true, autoAllowBashIfSandboxed: true, network: {allowedDomains: $domains}}} |
      if $paths | length > 0 then .sandbox.filesystem.allowWrite = $paths else . end
    ' > "$settings_file"
  fi
}

# Copy OpenSpec skills from the automation repo into the worktree so that
# headless Claude can invoke /openspec-ff-change, /openspec-apply-change, etc.
# Must be called after WORKTREE_DIR is set.
ensure_worktree_openspec_skills() {
  local src_skills="$PROJECT_ROOT/.claude/skills"
  if [ ! -d "$src_skills" ]; then
    echo "Warning: no OpenSpec skills found at $src_skills" >&2
    return
  fi

  mkdir -p "$WORKTREE_DIR/.claude/skills"
  for skill_dir in "$src_skills"/openspec-*/; do
    [ -d "$skill_dir" ] || continue
    local name
    name=$(basename "$skill_dir")
    cp -r "$skill_dir" "$WORKTREE_DIR/.claude/skills/$name"
  done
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
