## Why

Feature branches created by the automation pipeline can accumulate unrelated commits from other issues when reusing existing remote branches. This happens because `git worktree add` from `origin/<branch>` carries all commits, and the subsequent rebase doesn't filter them. The `|| true` on `git pull --rebase` also silently swallows errors, masking rebase failures.

## What Changes

- **sync_with_main** now handles rebase failures: aborts the rebase and returns non-zero instead of crashing or leaving a dirty state
- **git pull --rebase** in `implement-ticket.sh` logs errors instead of silently swallowing them with `|| true`
- New **validate_branch_commits** helper warns when a branch contains commits not referencing the expected issue number
- Branch reuse in both `plan-ticket.sh` and `implement-ticket.sh` now cherry-picks only relevant commits onto a clean `origin/main` base instead of checking out the full remote branch

## Capabilities

### New Capabilities
- `branch-commit-isolation`: Cherry-pick based branch recreation that filters out unrelated commits when reusing remote branches
- `branch-commit-validation`: Diagnostic warning when unexpected commits are detected on a feature branch

### Modified Capabilities

## Impact

- `scripts/common.sh` — updated `sync_with_main`, added `validate_branch_commits`
- `scripts/plan-ticket.sh` — branch creation logic rewritten to cherry-pick relevant commits
- `scripts/implement-ticket.sh` — branch recreation logic rewritten, `git pull --rebase` error handling fixed
