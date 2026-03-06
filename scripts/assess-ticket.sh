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

PROMPT="You are evaluating a GitHub issue for clarity. Determine if it has enough information to plan and implement.

Evaluate against these criteria:
1. Has clear acceptance criteria or expected behavior described
2. Has bounded scope that can be implemented in a single PR
3. Has enough technical context to begin without major assumptions

Issue #${ISSUE_NUMBER}: ${TITLE}

Body:
${BODY}

Comments:
${COMMENTS}

Respond with ONLY a JSON object (no markdown, no code fences):
- If clear: {\"status\": \"clear\", \"summary\": \"<brief summary of what needs to be done>\"}
- If unclear: {\"status\": \"needs_clarification\", \"questions\": [\"<specific question 1>\", \"<specific question 2>\", ...]}
"

echo "Starting Claude Code assessment..." >&2
RESULT=$("$SCRIPT_DIR/claude-stream.sh" "$PROMPT") || true
echo "Claude Code finished." >&2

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
