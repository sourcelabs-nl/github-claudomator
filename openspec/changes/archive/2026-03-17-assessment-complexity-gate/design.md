## Context

The pipeline currently treats all tickets identically: assess → plan (OpenSpec) → implement. For small, well-scoped tickets (one-line bug fixes, typo corrections, config changes), the full OpenSpec planning phase (proposal → design → specs → tasks) adds overhead without value. The assessment already produces concrete implementation steps that are sufficient for simple changes.

The assessment script (`assess-ticket.sh`) runs Claude headless with full codebase context and outputs JSON with `status`, `summary`, `steps`, and `assumptions`. The implementation script (`implement-ticket.sh`) currently assumes OpenSpec artifacts exist and invokes `/opsx:apply`. The `/api/approve` endpoint only accepts tickets in `plan_ready` state.

## Goals / Non-Goals

**Goals:**
- Add a `complexity` field to assessment output so the pipeline can distinguish simple from complex tickets
- Allow assessed tickets to skip planning and go directly to implementation
- Keep the user in control — complexity is a recommendation, not a hard gate
- Minimize changes to existing scripts — conditional paths, not rewrites

**Non-Goals:**
- Auto-implementing simple tickets without user action
- Changing the planning flow for complex tickets
- Adding story points, time estimates, or effort metrics
- Changing the verification/archive steps for simple ticket implementations

## Decisions

### Assessment prompt extension
Add complexity classification criteria to the existing assessment prompt (Phase 2). The assessment already has codebase context and produces steps — classifying complexity is a natural extension.

**Alternative considered**: Separate classification script. Rejected because it would require an additional Claude invocation (cost + latency) or work from assessment summary alone (less accurate).

### Heuristic criteria with judgment fallback
The prompt gives Claude explicit rules for "simple" classification (all must be true):
- Touches 1–2 files
- 1–3 concrete implementation steps
- Bug fix, typo, config change, or small behavioral tweak
- No new APIs, data model changes, or new dependencies
- Low risk — easy to review and revert

If the ticket doesn't fit neatly, Claude uses judgment. When in doubt, default to "complex" — unnecessary planning is safer than a botched implementation.

**Alternative considered**: Pure vibes-based ("would a dev implement this without a design doc?"). Rejected for lack of predictability and debuggability.

### Extend `/api/approve` to accept `assessed` state
Rather than creating a new endpoint, extend the existing `/api/approve` route to accept tickets in both `plan_ready` and `assessed` states. When accepting an `assessed` ticket, it transitions directly to `implementing` (skipping `approved` since there's no plan to approve).

**Alternative considered**: New `/api/implement-direct` endpoint. Rejected because the implementation trigger logic would be duplicated.

### State transition: `assessed → implementing`
For direct implementation, skip the `approved` state entirely. It exists to represent "plan reviewed and approved" — when there's no plan, the state is semantically misleading.

**Alternative considered**: `assessed → approved → implementing`. Rejected because `approved` implies plan review happened.

### Conditional prompt path in `implement-ticket.sh`
The script checks whether OpenSpec artifacts exist in the worktree. If they do, use the existing `/opsx:apply` prompt. If not, use the assessment summary + steps wrapped in a focused prompt that instructs Claude to implement exactly what's described without expanding scope.

The simple prompt includes:
- The assessment summary (codebase context, file references)
- The concrete steps
- Explicit "do not expand scope" instruction
- Same test/lint pre- and post-checks as the OpenSpec path

The worktree for simple tickets is created fresh (no planning branch exists), so the script needs to handle creating the branch and worktree from the default branch.

### Worktree creation for direct implementation
For simple tickets, no planning branch exists. The implementation script will create the branch and worktree from the default branch when the worktree doesn't exist and there's no remote branch. This replaces the current error ("Run planning first") with a fresh worktree setup.

### No changes to verification/archive for simple tickets
Simple tickets skip `/opsx:verify` and `/opsx:archive` since there are no OpenSpec artifacts to verify against or archive. The test/lint checks in the implementation prompt serve as the quality gate.

## Risks / Trade-offs

**[Misclassification — simple ticket is actually complex]** → Mitigated by "default to complex" rule and user override. User can always click "Plan" instead of "Implement" regardless of classification.

**[Assessment prompt becomes larger]** → Minimal risk. Adding ~10 lines of classification criteria to an already substantial prompt. The classification piggybacks on analysis Claude is already doing.

**[Simple implementation without verification]** → The implementation prompt includes test/lint checks. For genuinely simple changes (1-2 files, 1-3 steps), `/opsx:verify` adds more overhead than value. The PR review serves as the final quality gate.

**[Worktree creation for simple tickets adds complexity to implement-ticket.sh]** → The script already handles worktree recreation. Extending it to create from the default branch when no remote branch exists is a small addition.
