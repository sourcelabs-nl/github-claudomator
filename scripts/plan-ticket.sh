#!/usr/bin/env bash
set -euo pipefail

ISSUE_NUMBER="$1"
TITLE="$2"
BODY="$3"
ASSESSMENT="${4:-}"
REPO="${REPO:-}"

# Allow nested claude invocation
unset CLAUDECODE 2>/dev/null || true

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Determine repo name and work directory
if [ -n "$REPO" ]; then
  REPO_NAME="${REPO##*/}"
else
  REPO_NAME=$(grep 'repo:' "$PROJECT_ROOT/config.yaml" | head -1 | awk '{print $2}' | tr -d '"')
  REPO_NAME="${REPO_NAME##*/}"
fi
WORK_DIR="$PROJECT_ROOT/work/$REPO_NAME"

if [ ! -d "$WORK_DIR" ]; then
  mkdir -p "$PROJECT_ROOT/work"
  gh repo clone "$REPO" "$WORK_DIR" 2>&1 >&2
fi

# Derive names
CHANGE_NAME=$(echo "$TITLE" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9 ]//g' | tr ' ' '-' | sed 's/--*/-/g' | sed 's/^-//;s/-$//')
CHANGE_NAME="issue-${ISSUE_NUMBER}-${CHANGE_NAME}"
BRANCH_NAME="automation/${CHANGE_NAME}"
WORKTREE_DIR="$PROJECT_ROOT/work/worktrees/${CHANGE_NAME}"

cd "$WORK_DIR"

# Ensure main branch is up to date
DEFAULT_BRANCH=$(git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@' || echo "main")
git fetch origin --prune 2>&1 >&2

# Clean up any pre-existing local worktree and branch
if [ -d "$WORKTREE_DIR" ]; then
  echo "Cleaning up existing worktree..." >&2
  git worktree remove "$WORKTREE_DIR" --force 2>&1 >&2 || rm -rf "$WORKTREE_DIR"
fi
git branch -D "$BRANCH_NAME" 2>&1 >&2 || true

# Create worktree — reuse existing remote branch or create fresh from default branch
mkdir -p "$PROJECT_ROOT/work/worktrees"
if git rev-parse --verify "origin/${BRANCH_NAME}" >/dev/null 2>&1; then
  echo "Reusing existing remote branch ${BRANCH_NAME}..." >&2
  git worktree add "$WORKTREE_DIR" -b "$BRANCH_NAME" "origin/${BRANCH_NAME}" 2>&1 >&2
else
  git worktree add -b "$BRANCH_NAME" "$WORKTREE_DIR" "origin/${DEFAULT_BRANCH}" 2>&1 >&2
fi
cd "$WORKTREE_DIR"

# Download any screenshots from the issue body
IMAGE_DIR=$(echo "$BODY" | "$SCRIPT_DIR/download-images.sh") || true

IMAGE_PROMPT=""
if [ -n "$IMAGE_DIR" ]; then
  FILES=$(ls "$IMAGE_DIR"/ 2>/dev/null) || true
  if [ -n "$FILES" ]; then
    IMAGE_PROMPT="

The issue contains screenshots. IMPORTANT: Use the Read tool to view each image file before planning:
$(for f in "$IMAGE_DIR"/*; do echo "- $f"; done)
"
  fi
fi

# Build assessment block if available
ASSESSMENT_BLOCK=""
if [ -n "$ASSESSMENT" ]; then
  ASSESSMENT_BLOCK="

The following assessment has already been performed on this ticket. Use it to inform your planning — respect the identified steps, assumptions, and codebase context:

${ASSESSMENT}

"
fi

# Run Claude Code headless with /opsx:ff
PROMPT="IMPORTANT: You are running inside a sandbox. NEVER attempt to disable or bypass the sandbox. If a command fails due to sandbox restrictions, report the failure — do not work around it by disabling security measures.

IMPORTANT RULE: If ANYTHING in the ticket is unclear, ambiguous, missing acceptance criteria, missing technical context, or has insufficient detail to produce a confident plan — you MUST STOP IMMEDIATELY. Do NOT guess or make assumptions. Instead, output ONLY a JSON object (no markdown, no code fences) listing the specific questions that need answers:
{\"status\": \"needs_clarification\", \"questions\": [\"Question 1\", \"Question 2\"]}
${IMAGE_PROMPT}${ASSESSMENT_BLOCK}
Only if the ticket is fully clear and you can confidently plan it, proceed with: /opsx:ff ${CHANGE_NAME} — ${TITLE}. ${BODY}"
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

  # Push and create draft PR
  git push -u origin "$BRANCH_NAME" 2>&1 >&2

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
