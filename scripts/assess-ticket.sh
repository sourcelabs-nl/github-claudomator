#!/usr/bin/env bash
set -euo pipefail

ISSUE_NUMBER="$1"
TITLE="$2"
BODY="$3"
COMMENTS="${4:-[]}"
REPO="${REPO:-}"

# Allow nested claude invocation
unset CLAUDECODE 2>/dev/null || true

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Determine repo name and cd into the cloned repo so Claude has codebase context
if [ -n "$REPO" ]; then
  REPO_NAME="${REPO##*/}"
else
  REPO_NAME=$(grep 'repo:' "$PROJECT_ROOT/config.yaml" | head -1 | awk '{print $2}' | tr -d '"')
  REPO_NAME="${REPO_NAME##*/}"
fi

WORK_DIR="$PROJECT_ROOT/work/$REPO_NAME"
if [ -d "$WORK_DIR" ]; then
  cd "$WORK_DIR"
  echo "Running assessment from repo: $WORK_DIR" >&2
else
  echo "Warning: Target repo not cloned at $WORK_DIR — running without codebase context" >&2
fi

# Download any screenshots from the issue body and comments
ALL_TEXT="${BODY}
${COMMENTS}"
IMAGE_DIR=$(echo "$ALL_TEXT" | "$SCRIPT_DIR/download-images.sh") || true

IMAGE_PROMPT=""
if [ -n "$IMAGE_DIR" ]; then
  FILES=$(ls "$IMAGE_DIR"/ 2>/dev/null) || true
  if [ -n "$FILES" ]; then
    IMAGE_PROMPT="

The issue contains screenshots. IMPORTANT: Use the Read tool to view each image file before making your assessment:
$(for f in "$IMAGE_DIR"/*; do echo "- $f"; done)
"
  fi
fi

PROMPT="You are evaluating a GitHub issue for clarity. Determine if it has enough information to plan and implement.

Evaluate against these criteria:
1. Has clear acceptance criteria or expected behavior described
2. Has bounded scope that can be implemented in a single PR
3. Has enough technical context to begin without major assumptions

Issue #${ISSUE_NUMBER}: ${TITLE}

Body:
${BODY}

Comments:
${COMMENTS}${IMAGE_PROMPT}

Respond with ONLY a JSON object (no markdown, no code fences):
- If clear: {\"status\": \"clear\", \"summary\": \"<brief summary of what needs to be done>\"}
- If unclear: {\"status\": \"needs_clarification\", \"questions\": [\"<specific question 1>\", \"<specific question 2>\", ...]}
"

echo "Starting Claude Code assessment..." >&2
RESULT=$("$SCRIPT_DIR/claude-stream.sh" "$PROMPT" 2>/dev/null) || true
echo "Claude Code finished." >&2

# Clean up downloaded images
[ -n "$IMAGE_DIR" ] && rm -rf "$IMAGE_DIR"

# Try to extract JSON from the result
if echo "$RESULT" | jq . >/dev/null 2>&1; then
  echo "$RESULT"
else
  # Try to find JSON in the output
  JSON=$(echo "$RESULT" | grep -o '{.*}' | head -1)
  if echo "$JSON" | jq . >/dev/null 2>&1; then
    echo "$JSON"
  else
    echo '{"status": "needs_clarification", "questions": ["Assessment could not parse ticket — manual review needed"]}'
  fi
fi
