## 1. Assessment Prompt & Script

- [x] 1.1 Add complexity classification criteria to the assessment prompt in `assess-ticket.sh` — add heuristic rules (1-2 files, 1-3 steps, bug fix/typo/config, no new APIs/data model, low risk) with "default to complex when in doubt" fallback
- [x] 1.2 Update the JSON output format in the assessment prompt to include `"complexity": "simple"|"complex"` for clear assessments
- [x] 1.3 Update the assessment GitHub comment formatting (in `/api/scan/route.ts`) to include the complexity classification

## 2. Database & API

- [x] 2.1 Add `complexity` column (TEXT, nullable) to the `tickets` table in `db.ts` with inline migration
- [x] 2.2 Add `complexity` to the `Ticket` interface and `updateTicketState` extra parameters in `db.ts`
- [x] 2.3 Store the `complexity` value from assessment results in `/api/scan/route.ts` when updating ticket state to `assessed`
- [x] 2.4 Extend `/api/approve/route.ts` to accept tickets in `assessed` state — transition directly to `implementing` (skip `approved` state), pass assessment summary and steps to the implementation script

## 3. Implementation Script

- [x] 3.1 Modify `implement-ticket.sh` to accept optional assessment summary and steps parameters
- [x] 3.2 Add conditional prompt path: when assessment data is provided (no OpenSpec artifacts), build a focused prompt using the assessment summary + steps with "do not expand scope" instruction
- [x] 3.3 Handle worktree creation for direct implementation — create branch and worktree from default branch when no remote branch exists (instead of erroring)
- [x] 3.4 Skip `/opsx:verify` and `/opsx:archive` steps when implementing from assessment data (no OpenSpec artifacts)

## 4. Dashboard UI

- [x] 4.1 Add "Implement" button to assessed ticket cards alongside the existing "Start" (plan) button
- [x] 4.2 Wire the "Implement" button to open the implementation dialog and call `/api/approve` with the ticket id
- [x] 4.3 Add complexity badge ("Simple"/"Complex") to assessed ticket cards
- [x] 4.4 Visually emphasize the recommended button based on complexity — highlight "Implement" for simple, "Start" for complex
