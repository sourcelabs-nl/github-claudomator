#!/usr/bin/env bash
set -euo pipefail
trap 'if [ $? -ne 0 ]; then jq -n --arg err "Script failed unexpectedly" \
  "{\"status\": \"error\", \"error\": \$err}"; fi' EXIT

export ISSUE_NUMBER="$1"
TITLE="$2"
BODY="$3"
ASSESSMENT="${4:-}"
REPO="${REPO:-}"

# Allow nested claude invocation
unset CLAUDECODE 2>/dev/null || true

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
source "$SCRIPT_DIR/common.sh"

resolve_repo_name
ensure_repo_cloned

# Derive names
derive_names
export DOCKER_CONTAINER_NAME
DOCKER_CONTAINER_NAME=$(docker_container_name)

cd "$WORK_DIR"

# Ensure main branch is up to date
resolve_default_branch
git fetch origin --prune 2>&1 >&2

# Clean up any pre-existing local worktree and branch
# NOTE: fetch is done above (needed for branch existence check); sync_with_main rebases after worktree creation
if [ -d "$WORKTREE_DIR" ]; then
  echo "Cleaning up existing worktree..." >&2
  git worktree remove "$WORKTREE_DIR" --force 2>&1 >&2 || rm -rf "$WORKTREE_DIR"
fi
git branch -D "$BRANCH_NAME" 2>&1 >&2 || true

# Create worktree — cherry-pick own commits from remote branch or create fresh from default branch
mkdir -p "$PROJECT_ROOT/work/worktrees"
if git rev-parse --verify "origin/${BRANCH_NAME}" >/dev/null 2>&1; then
  echo "Reusing existing remote branch ${BRANCH_NAME}..." >&2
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
  git worktree add -b "$BRANCH_NAME" "$WORKTREE_DIR" "origin/${DEFAULT_BRANCH}" 2>&1 >&2
fi
cd "$WORKTREE_DIR"

# Rebase onto latest main as safety net
sync_with_main

# Warn about any unexpected commits on the branch
validate_branch_commits "$ISSUE_NUMBER"

# Download any screenshots from the issue body
build_image_prompt "$BODY" "planning"

# Build assessment block if available
ASSESSMENT_BLOCK=""
if [ -n "$ASSESSMENT" ]; then
  ASSESSMENT_BLOCK="

The following assessment has already been performed on this ticket. Use it to inform your planning — respect the identified steps, assumptions, and codebase context:

${ASSESSMENT}

"
fi

# Provision hooks and OpenSpec skills into the worktree
ensure_worktree_hooks
ensure_worktree_openspec_skills

# Run Claude Code headless with /openspec-ff-change
PROMPT="IMPORTANT RULE: If ANYTHING in the ticket is unclear, ambiguous, missing acceptance criteria, missing technical context, or has insufficient detail to produce a confident plan — you MUST STOP IMMEDIATELY. Do NOT guess or make assumptions. Instead, output ONLY a JSON object (no markdown, no code fences) listing the specific questions that need answers:
{\"status\": \"needs_clarification\", \"questions\": [\"Question 1\", \"Question 2\"]}
${IMAGE_PROMPT}${ASSESSMENT_BLOCK}
Only if the ticket is fully clear and you can confidently plan it, proceed with: /openspec-ff-change ${CHANGE_NAME} — ${TITLE}. ${BODY}"
echo "Starting Claude Code planning..." >&2
echo "Working directory: $(pwd)" >&2
RESULT=$(cd "$WORKTREE_DIR" && "$SCRIPT_DIR/claude-stream.sh" "$PROMPT") || true
echo "Claude Code finished." >&2

# Clean up downloaded images
[ -n "$IMAGE_DIR" ] && rm -rf "$IMAGE_DIR"

if [ -z "$RESULT" ]; then
  jq -n '{"status": "error", "error": "Claude produced no output"}'
  exit 0
fi

# Check if Claude stopped due to unclear specs (returned needs_clarification JSON)
CLARITY_CHECK=$(echo "$RESULT" | grep -o '{"status":\s*"needs_clarification".*}' | head -1) || true
if [ -n "$CLARITY_CHECK" ] && echo "$CLARITY_CHECK" | jq . >/dev/null 2>&1; then
  echo "$CLARITY_CHECK"
  exit 0
fi

# Check if the openspec artifacts were created
CHANGE_DIR="$WORKTREE_DIR/openspec/changes/$CHANGE_NAME"
if [ -d "$CHANGE_DIR" ] && [ -f "$CHANGE_DIR/tasks.md" ]; then
  # Commit the plan artifacts (ensure we're in the worktree)
  cd "$WORKTREE_DIR"
  git add openspec/ 2>&1 >&2
  git commit -m "plan: add OpenSpec artifacts for #${ISSUE_NUMBER} — ${TITLE}" 2>&1 >&2 || true

  # Push and create or reuse draft PR
  git push -u origin "$BRANCH_NAME" 2>&1 >&2

  # Check if an open PR already exists for this branch (closed PRs from restarts should be ignored)
  EXISTING_PR=$(gh pr view "$BRANCH_NAME" --repo "$REPO" --json url,state --jq 'select(.state == "OPEN") | .url' 2>/dev/null) || true

  if [ -n "$EXISTING_PR" ]; then
    echo "Reusing existing PR: $EXISTING_PR" >&2
    PR_URL="$EXISTING_PR"
  else
    PR_URL=$(gh pr create \
      --repo "$REPO" \
      --title "plan #${ISSUE_NUMBER}: ${TITLE}" \
      --body "## Plan for #${ISSUE_NUMBER}

This PR contains the OpenSpec plan artifacts for review. Once approved, implementation will be added to this branch.

### How to review
- Check \`openspec/changes/${CHANGE_NAME}/proposal.md\` for the **why**
- Check \`openspec/changes/${CHANGE_NAME}/design.md\` for the **how**
- Check \`openspec/changes/${CHANGE_NAME}/tasks.md\` for the **task breakdown**
- Check \`openspec/changes/${CHANGE_NAME}/specs/\` for **detailed specs**

### Next steps
Approve this plan on the **Automation Dashboard** to trigger implementation.

---
_Generated by automation pipeline_" \
      --draft \
      --head "$BRANCH_NAME" 2>&1) || true
  fi

  # Build summary from artifacts
  SUMMARY=""
  if [ -f "$CHANGE_DIR/proposal.md" ]; then
    SUMMARY=$(cat "$CHANGE_DIR/proposal.md")
  fi

  jq -n \
    --arg summary "$SUMMARY" \
    --arg change "$CHANGE_NAME" \
    --arg branch "$BRANCH_NAME" \
    --arg pr_url "$PR_URL" \
    '{"status": "success", "summary": $summary, "change_name": $change, "branch": $branch, "pr_url": $pr_url}'
else
  TAIL=$(echo "$RESULT" | tail -40)
  jq -n --arg output "$TAIL" '{"status": "has_doubts", "doubts": ["Planning did not produce artifacts. Review the output:", $output]}'
fi
