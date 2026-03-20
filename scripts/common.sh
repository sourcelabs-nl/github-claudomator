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

# Derive the Docker container name for this ticket's worktree steps.
# Requires: CHANGE_NAME (from derive_names)
# Returns: the container name on stdout
docker_container_name() {
  echo "automation-${CHANGE_NAME}"
}

# Remove the persistent Docker container for this ticket.
# Safe to call even if no container exists or Docker is not available.
# Requires: CHANGE_NAME (from derive_names)
remove_docker_container() {
  local name
  name=$(docker_container_name)
  docker rm -f "$name" 2>/dev/null || true
}

# Ensure a directory has PostToolUse hooks for dashboard log streaming.
# For sandbox/none modes: writes HTTP hooks to project-level settings.json.
# For Docker mode: skipped here, hooks are configured at user level via
# command hooks in docker-exec.sh (Claude Code blocks HTTP to private IPs).
# Usage: ensure_claude_hooks <directory> [issue_number]
ensure_claude_hooks() {
  # In Docker mode, hooks are handled by docker-exec.sh (command hooks)
  if [ "${ISOLATION_MODE:-sandbox}" = "docker" ]; then
    return
  fi

  local target_dir="$1"
  local issue_number="${2:-}"
  local settings_file="$target_dir/.claude/settings.json"
  local hook_url="http://localhost:3000/api/hooks"
  if [ -n "$issue_number" ]; then
    hook_url="${hook_url}?issue=${issue_number}"
  fi

  local merge_json
  merge_json=$(jq -n --arg url "$hook_url" '{
    hooks: {
      PostToolUse: [{
        hooks: [{
          type: "http",
          url: $url,
          timeout: 5
        }]
      }]
    }
  }')

  mkdir -p "$target_dir/.claude"

  if [ -f "$settings_file" ]; then
    local updated
    updated=$(jq --argjson overrides "$merge_json" '. * $overrides' "$settings_file") || true
    if [ -n "$updated" ]; then
      echo "$updated" > "$settings_file"
    fi
  else
    echo "$merge_json" > "$settings_file"
  fi
}

# Ensure the worktree has PostToolUse hooks for dashboard log streaming.
# Must be called after WORKTREE_DIR is set.
ensure_worktree_hooks() {
  ensure_claude_hooks "$WORKTREE_DIR"
  ensure_worktree_excludes
}

# Exclude automation-injected files from git in the worktree.
# - .git/info/exclude: prevents untracked injected files from being staged
# - assume-unchanged: hides modifications to already-tracked files we overwrite
# Must be called after WORKTREE_DIR is set.
ensure_worktree_excludes() {
  local git_dir
  git_dir=$(git -C "$WORKTREE_DIR" rev-parse --git-dir 2>/dev/null) || return

  # Exclude untracked injected files via .git/info/exclude
  local exclude_file="$git_dir/info/exclude"
  local marker="# automation-pipeline-injected"
  if ! [ -f "$exclude_file" ] || ! grep -q "$marker" "$exclude_file"; then
    mkdir -p "$(dirname "$exclude_file")"
    cat >> "$exclude_file" <<EOF

$marker
.claude/settings.json
.claude/skills/
.docker-creds.json
EOF
  fi

  # Hide modifications to tracked files we overwrite
  for f in .claude/settings.json; do
    if git -C "$WORKTREE_DIR" ls-files --error-unmatch "$f" &>/dev/null; then
      git -C "$WORKTREE_DIR" update-index --assume-unchanged "$f" 2>/dev/null || true
    fi
  done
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

# Resolve the default branch name from the remote HEAD.
# Sets: DEFAULT_BRANCH
resolve_default_branch() {
  local repo_dir="${1:-$WORK_DIR}"
  DEFAULT_BRANCH=$(git -C "$repo_dir" symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@' || echo "main")
}

# Ensure the target repo is cloned into WORK_DIR.
# Requires: REPO, REPO_NAME, PROJECT_ROOT
# Sets: WORK_DIR
ensure_repo_cloned() {
  WORK_DIR="$PROJECT_ROOT/work/$REPO_NAME"
  if [ ! -d "$WORK_DIR" ]; then
    echo "Cloning target repo to $WORK_DIR..." >&2
    mkdir -p "$PROJECT_ROOT/work"
    gh repo clone "$REPO" "$WORK_DIR" 2>&1 >&2
  fi
}

# Download images from text and build an IMAGE_PROMPT string.
# Usage: build_image_prompt "$ALL_TEXT" "assessment|planning"
# Sets: IMAGE_DIR, IMAGE_PROMPT
build_image_prompt() {
  local text="$1"
  local purpose="${2:-assessment}"
  IMAGE_DIR=$(echo "$text" | "$SCRIPT_DIR/download-images.sh") || true
  IMAGE_PROMPT=""
  if [ -n "$IMAGE_DIR" ]; then
    local files
    files=$(ls "$IMAGE_DIR"/ 2>/dev/null) || true
    if [ -n "$files" ]; then
      IMAGE_PROMPT="

The issue contains screenshots. IMPORTANT: Use the Read tool to view each image file before making your ${purpose}:
$(for f in "$IMAGE_DIR"/*; do echo "- $f"; done)
"
    fi
  fi
}

# Rebase the current worktree onto the latest default branch from origin.
# Must be called from inside the worktree (after cd "$WORKTREE_DIR").
# Requires: WORK_DIR to be set (the bare/main clone).
sync_with_main() {
  resolve_default_branch "$WORK_DIR"
  local default_branch="$DEFAULT_BRANCH"
  echo "Syncing worktree with origin/${default_branch}..." >&2
  git fetch origin --prune 2>&1 >&2
  if ! git rebase "origin/${default_branch}" 2>&1 >&2; then
    echo "ERROR: rebase onto origin/${default_branch} failed — aborting rebase" >&2
    git rebase --abort 2>&1 >&2 || true
    return 1
  fi
}

# Warn if the branch contains commits that don't reference the expected issue.
# Usage: validate_branch_commits "$ISSUE_NUMBER"
validate_branch_commits() {
  local issue="$1"
  resolve_default_branch "$WORK_DIR"
  local unexpected
  unexpected=$(git log "origin/${DEFAULT_BRANCH}..HEAD" --pretty=format:"%h %s" | grep -v "#${issue}" | grep -v "openspec" | grep -v "chore:") || true
  if [ -n "$unexpected" ]; then
    echo "WARNING: branch contains commits not referencing #${issue}:" >&2
    echo "$unexpected" >&2
  fi
}
