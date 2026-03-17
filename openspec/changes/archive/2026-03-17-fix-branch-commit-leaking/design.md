## Context

The automation pipeline creates feature branches per issue using git worktrees. When a branch already exists on the remote (e.g., from a previous planning or implementation run), the scripts check it out directly with `git worktree add ... "origin/<branch>"`. This carries all commits from the remote branch — including commits that may belong to other issues if the branch was contaminated.

The root cause is that `git worktree add` from a remote tracking branch creates a local branch at that exact point, inheriting all its commits regardless of origin.

## Goals / Non-Goals

**Goals:**
- Ensure feature branches only contain commits relevant to their issue
- Surface rebase failures clearly instead of silently swallowing them
- Provide diagnostic warnings when unexpected commits are detected

**Non-Goals:**
- Blocking pushes on validation failure (warning only, for now)
- Changing the worktree-per-issue architecture
- Handling cherry-pick conflicts (fail fast if a cherry-pick can't apply cleanly)

## Decisions

### Cherry-pick over rebase for branch reuse
When reusing an existing remote branch, we reset to `origin/main` and cherry-pick only commits whose messages reference the issue number, change name, `openspec`, or `chore:`. This guarantees a clean base.

**Alternative considered**: Deep rebase with `--onto` — more complex, still carries unrelated commits if they were merged.

### Warning-only validation
`validate_branch_commits` logs warnings but doesn't block the push. This avoids breaking the pipeline for edge cases (e.g., legitimate dependency commits) while still making contamination visible in logs.

### Commit message matching heuristic
Commits are matched by grep for `#<issue_number>`, `<change_name>`, `openspec`, or `chore:`. This covers all commits the pipeline creates. Third-party commits or manual commits without these patterns will be filtered out (which is the desired behavior).

## Risks / Trade-offs

- **Cherry-pick conflicts** → The cherry-pick will fail if a relevant commit can't apply cleanly on current main. This is acceptable — it surfaces real conflicts early rather than hiding them.
- **False negatives in commit matching** → A manually pushed commit without `#<number>` in the message would be filtered out. Mitigation: the validation warning will flag this.
- **`sync_with_main` returning non-zero** → Callers using `set -e` will now exit on rebase failure. This is intentional — a failed rebase should not be silently ignored.

## Open Questions

None — implementation is straightforward shell script changes.
