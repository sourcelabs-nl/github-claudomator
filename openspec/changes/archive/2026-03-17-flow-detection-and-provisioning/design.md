## Context

The pipeline has two implementation paths: Direct (assessment → implement) and OpenSpec (assessment → plan → review → implement → verify → archive). Currently, the pipeline assumes all target repos support OpenSpec, but this isn't true — repos need `.claude/skills/openspec-*/` to be present for the OpenSpec flow to work, and these are typically gitignored. When a user clicks "Plan" for a non-OpenSpec repo, the pipeline silently fails because the skills aren't in the worktree.

The dashboard shows a complexity badge ("Simple"/"Complex") that implicitly maps to flow selection, but this conflates two separate concerns: ticket complexity and repo capability.

## Goals / Non-Goals

**Goals:**
- Auto-detect whether a target repo uses OpenSpec (check for `openspec/` directory)
- Always provision skills into worktrees before OpenSpec flow execution
- Show a clear flow indicator in the UI (Direct vs OpenSpec)
- Allow opt-in to OpenSpec flow for non-OpenSpec repos via confirm dialog
- Switch pipeline scripts from `/opsx:*` commands to `/openspec-*-change` skills
- Conditionally show/hide the Plan button based on the flow matrix

**Non-Goals:**
- Permanently onboarding repos with OpenSpec (provisioning is worktree-only)
- Changing the assessment complexity classification logic
- Modifying what the OpenSpec skills themselves do
- Changing the Direct implementation flow

## Decisions

### 1. Detection: check for `openspec/` directory in repo root

The simplest reliable signal that a project uses OpenSpec is the presence of `openspec/` in the repo root. This directory is always committed (unlike `.claude/` which is gitignored). No need to check for skills, commands, or CLI installation — `openspec/` is the canonical marker.

Detection runs in the scan route after cloning/fetching the repo, before ticket creation. The result is stored per-ticket as `openspec_available`.

**Why per-ticket instead of per-repo?** There's no `repos` table in the schema. Adding one is heavier than needed. Per-ticket storage is slightly redundant but requires only a column migration. It also handles the edge case where a repo adds OpenSpec mid-flight — new tickets automatically pick up the change.

### 2. Storage: `openspec_available` TEXT column on tickets

Add a nullable TEXT column `openspec_available` to the tickets table (SQLite doesn't have native booleans). Values: `"true"`, `"false"`, or `null` (for pre-existing tickets). The migration follows the existing pattern of checking `PRAGMA table_info` and adding the column if missing.

Pre-existing tickets with `null` are treated as `openspec_available = false` in the UI — safe default.

### 3. Provisioning: copy skills from automation repo into worktree

Before any OpenSpec skill invocation, the pipeline script copies `.claude/skills/openspec-*/` from `$PROJECT_ROOT/.claude/skills/` into `$WORKTREE_DIR/.claude/skills/`. This is a simple `cp -r` with `mkdir -p` for the target directory.

This runs unconditionally for all OpenSpec flow executions — whether the repo has OpenSpec or not. The skills in `.claude/` are gitignored in target repos, so they won't appear in the repo's history. For our worktree commits we need to ensure `openspec-*/SKILL.md` files are not accidentally staged — the existing `git add openspec/` in `plan-ticket.sh` already scopes to only the openspec artifacts, not `.claude/`.

A new `ensure_worktree_openspec_skills` helper in `common.sh` handles this, following the pattern of `ensure_worktree_sandbox_network`.

### 4. Pipeline invocation: skills instead of commands

Change all pipeline script invocations:
- `plan-ticket.sh`: `/opsx:ff` → `/openspec-ff-change`
- `implement-ticket.sh`: `/opsx:apply` → `/openspec-apply-change`
- `implement-ticket.sh`: `/opsx:verify` → `/openspec-verify-change`
- `implement-ticket.sh`: `/opsx:archive` → `/openspec-archive-change`

This aligns with the provisioning approach (we provision skills, not commands) and means the same mechanism works whether the user is interactive or the pipeline is headless.

### 5. UI: flow indicator replaces complexity badge

The current complexity badge ("Simple"/"Complex") is replaced with a two-part indicator:
- **Primary**: Flow label — "Direct" (with lightning icon) or "OpenSpec" (with document icon)
- **Secondary**: Complexity — "Simple" or "Complex"

The flow label reflects the *recommended* flow based on the decision matrix:

| Complexity | OpenSpec Available | Recommended Flow | Plan Button |
|---|---|---|---|
| Simple | Yes | Direct | Shown (not emphasized) |
| Simple | No | Direct | Hidden |
| Complex | Yes | OpenSpec | Shown (emphasized) |
| Complex | No | Direct | Shown (with opt-in confirm) |

### 6. Opt-in confirm dialog for non-OpenSpec repos

When a user clicks "Plan" on a ticket where `openspec_available = false`, a `window.confirm()` dialog appears: "This repo doesn't have OpenSpec. Provision it into the worktree for planning? The commands won't be committed to the repo."

If confirmed, the planning pipeline runs normally — provisioning happens automatically in `plan-ticket.sh`. If cancelled, nothing happens.

This uses `window.confirm()` consistent with other destructive action dialogs (Restart, Dismiss, Archive) per project conventions.

## Risks / Trade-offs

- **[Risk] Pre-existing tickets have `openspec_available = null`** → Mitigation: treat `null` as `false` in the UI. Next scan will populate the correct value for any still-active tickets.
- **[Risk] Skills copied into worktree could be accidentally committed** → Mitigation: `plan-ticket.sh` already uses `git add openspec/` (not `git add -A`), so `.claude/skills/` won't be staged. The implementation script uses `git add -A` but `.claude/` should be in the target repo's `.gitignore`. Add a safety `git reset HEAD .claude/skills/` before commits if needed.
- **[Trade-off] Per-ticket storage vs per-repo** → Slightly redundant but avoids schema complexity. The detection is cheap (directory existence check) and runs every scan.
- **[Trade-off] Always provisioning skills even for onboarded repos** → Ensures consistency and avoids conditional logic. The copy is fast (10 small files) and idempotent.
