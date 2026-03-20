#!/usr/bin/env bash
set -euo pipefail
trap 'if [ $? -ne 0 ]; then jq -n --arg err "Script failed unexpectedly" \
  "{\"status\": \"error\", \"error\": \$err}"; fi' EXIT

export ISSUE_NUMBER="$1"
TITLE="$2"
BODY="$3"
COMMENTS="${4:-[]}"
FEEDBACK="${5:-}"
REPO="${REPO:-}"

# Allow nested claude invocation
unset CLAUDECODE 2>/dev/null || true

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
source "$SCRIPT_DIR/common.sh"

# Determine repo name and cd into the cloned repo so Claude has codebase context
resolve_repo_name
ensure_repo_cloned

cd "$WORK_DIR"
echo "Updating repo before assessment..." >&2
git fetch origin --prune 2>&1 >&2 || true
resolve_default_branch
git checkout "$DEFAULT_BRANCH" 2>&1 >&2 || true
git pull origin "$DEFAULT_BRANCH" 2>&1 >&2 || true
echo "Running assessment from repo: $WORK_DIR" >&2

# Download any screenshots from the issue body and comments
build_image_prompt "${BODY}
${COMMENTS}" "assessment"

PROMPT="You are evaluating a GitHub issue. Your job has two phases:

PHASE 1 — VALIDITY CHECK (bug reports only)
If the issue is labeled as or describes a bug, verify whether the bug actually exists:
- Search the codebase for the relevant code (files, functions, components mentioned in the report)
- Check if the reported behavior matches what the code actually does
- Check if the bug has already been fixed in the current codebase

Rules for rejection:
- ONLY reject bug reports, never feature requests or enhancements
- You MUST have positive evidence to reject (e.g. the code clearly handles the case correctly, or the fix is already present). \"I could not find the code\" is NOT grounds for rejection.
- The reason must be respectful and helpful — it will be posted as a comment for the issue author

If the bug report is invalid, respond with:
{\"status\": \"rejected\", \"reason\": \"<explanation for the issue author>\", \"evidence\": [\"<file:line references>\"]}

If the issue is not a bug report, or the bug appears genuine, proceed to Phase 2.

PHASE 2 — CLARITY CHECK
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
$([ -n "$FEEDBACK" ] && echo "
User feedback (use this to guide your assessment):
${FEEDBACK}
" || true)
PHASE 3 — COMPLEXITY CLASSIFICATION (clear tickets only)
If the ticket passed Phase 2 as clear, classify its complexity as \"simple\" or \"complex\".

A ticket is \"simple\" ONLY when ALL of the following are true:
- The implementation touches 1-2 files
- There are 1-3 concrete implementation steps
- The change is a bug fix, typo correction, config change, or small behavioral tweak
- No new APIs, data model changes, or new dependencies are introduced
- The change is low risk — easy to review and revert

If ANY criterion is not met, or if you are unsure, classify as \"complex\".
When in doubt, always default to \"complex\".

Respond with ONLY a JSON object (no markdown, no code fences):
- If clear: {\"status\": \"clear\", \"complexity\": \"simple|complex\", \"summary\": \"<detailed summary>\", \"steps\": [\"<step 1>\", \"<step 2>\", ...], \"assumptions\": [\"<assumption 1>\", \"<assumption 2>\"]}
- If unclear: {\"status\": \"needs_clarification\", \"questions\": [\"<specific question 1>\", ...], \"assumptions\": [\"<assumption 1>\", ...]}
- If rejected (bug reports only): {\"status\": \"rejected\", \"reason\": \"<explanation for the issue author>\", \"evidence\": [\"<file:line references>\"]}

Guidelines for the fields:
- \"summary\": A detailed paragraph explaining what needs to be done and why. Reference specific files, patterns, and technical details you found in the codebase (e.g. \"The allowance_types table has columns: id, name, displayName, active. The existing Professionals page at src/pages/professionals/ uses a DataTable+Dialog CRUD pattern that should be followed.\"). The goal is to give the reviewer enough context to approve or reject without having to dig into the code themselves.
- \"steps\": A list of concrete implementation steps with enough detail to act on (e.g. \"Add CRUD endpoints in the OAS spec at openapi/spec.yaml following the existing /professionals pattern\", \"Create AllowanceTypesPage component using DataTable and FormDialog like src/pages/professionals/ProfessionalsPage.tsx\").
- \"assumptions\": List any assumptions you made based on the codebase or conventions you observed (e.g. \"Assumed CRUD follows the same pattern as the existing professionals page based on similar entity pages\"). This helps the user verify your reasoning.
- \"reason\": (rejected only) A respectful explanation for the issue author explaining why the bug report appears invalid. Reference specific code that shows the reported behavior does not occur.
- \"evidence\": (rejected only) File and line references supporting the rejection (e.g. \"src/utils/calc.ts:42\").
"

# Provision hooks for dashboard log streaming (tool usage visibility)
# In Docker mode this is a no-op (hooks are configured via docker-exec.sh).
SETTINGS_FILE="$WORK_DIR/.claude/settings.json"
SETTINGS_BACKUP=""
if [ -f "$SETTINGS_FILE" ]; then
  SETTINGS_BACKUP=$(cat "$SETTINGS_FILE")
fi
ensure_claude_hooks "$WORK_DIR" "$ISSUE_NUMBER"

echo "Starting Claude Code assessment..." >&2
RESULT=$("$SCRIPT_DIR/claude-stream.sh" "$PROMPT") || true
echo "Claude Code finished." >&2

# Restore original settings (or remove if we created it)
if [ -n "$SETTINGS_BACKUP" ]; then
  echo "$SETTINGS_BACKUP" > "$SETTINGS_FILE"
elif [ -f "$SETTINGS_FILE" ]; then
  rm -f "$SETTINGS_FILE"
  rmdir "$WORK_DIR/.claude" 2>/dev/null || true
fi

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
