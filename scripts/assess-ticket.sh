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
if [ ! -d "$WORK_DIR" ]; then
  echo "Cloning target repo to $WORK_DIR..." >&2
  mkdir -p "$PROJECT_ROOT/work"
  gh repo clone "$REPO" "$WORK_DIR" 2>&1 >&2
fi

cd "$WORK_DIR"
echo "Updating repo before assessment..." >&2
git fetch origin --prune 2>&1 >&2 || true
DEFAULT_BRANCH=$(git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@' || echo "main")
git checkout "$DEFAULT_BRANCH" 2>&1 >&2 || true
git pull origin "$DEFAULT_BRANCH" 2>&1 >&2 || true
echo "Running assessment from repo: $WORK_DIR" >&2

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

IMPORTANT: You are running inside the project repository. Before flagging something as unclear, USE THE CODEBASE to answer your own questions. For example, if the issue references a database table, schema, API endpoint, or module — search for it, read the relevant files, and use what you find. If something is still genuinely unclear after checking the codebase, it is OK to ask for clarification.

Evaluate against these criteria:
1. Has clear acceptance criteria or expected behavior described
2. Has bounded scope that can be implemented in a single PR
3. Has enough technical context (between the issue and the codebase) to begin without major assumptions

Issue #${ISSUE_NUMBER}: ${TITLE}

Body:
${BODY}

Comments:
${COMMENTS}${IMAGE_PROMPT}

Respond with ONLY a JSON object (no markdown, no code fences):
- If clear: {\"status\": \"clear\", \"summary\": \"<detailed summary>\", \"steps\": [\"<step 1>\", \"<step 2>\", ...], \"assumptions\": [\"<assumption 1>\", \"<assumption 2>\"]}
- If unclear: {\"status\": \"needs_clarification\", \"questions\": [\"<specific question 1>\", ...], \"assumptions\": [\"<assumption 1>\", ...]}

Guidelines for the fields:
- \"summary\": A detailed paragraph explaining what needs to be done and why. Reference specific files, patterns, and technical details you found in the codebase (e.g. \"The allowance_types table has columns: id, name, displayName, active. The existing Professionals page at src/pages/professionals/ uses a DataTable+Dialog CRUD pattern that should be followed.\"). The goal is to give the reviewer enough context to approve or reject without having to dig into the code themselves.
- \"steps\": A list of concrete implementation steps with enough detail to act on (e.g. \"Add CRUD endpoints in the OAS spec at openapi/spec.yaml following the existing /professionals pattern\", \"Create AllowanceTypesPage component using DataTable and FormDialog like src/pages/professionals/ProfessionalsPage.tsx\").
- \"assumptions\": List any assumptions you made based on the codebase or conventions you observed (e.g. \"Assumed CRUD follows the same pattern as the existing professionals page based on similar entity pages\"). This helps the user verify your reasoning.
"

echo "Starting Claude Code assessment..." >&2
RESULT=$("$SCRIPT_DIR/claude-stream.sh" "$PROMPT") || true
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
