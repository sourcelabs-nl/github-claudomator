## ADDED Requirements

### Requirement: Cherry-pick based branch recreation
When reusing an existing remote branch, the pipeline SHALL create the worktree from `origin/main` and cherry-pick only commits whose messages match the current issue. Commits are matched if their message contains `#<issue_number>`, `<change_name>`, `openspec`, or `chore:`.

#### Scenario: Reusing a remote branch with mixed commits
- **WHEN** the remote branch exists and contains commits from multiple issues
- **THEN** only commits referencing the current issue number, change name, `openspec`, or `chore:` SHALL be cherry-picked onto a clean `origin/main` base

#### Scenario: Reusing a remote branch with only relevant commits
- **WHEN** the remote branch exists and all commits reference the current issue
- **THEN** all commits SHALL be cherry-picked onto the clean base

#### Scenario: No existing remote branch
- **WHEN** no remote branch exists for the issue
- **THEN** a fresh branch SHALL be created from `origin/main` (existing behavior unchanged)

### Requirement: Rebase error handling in sync_with_main
The `sync_with_main` function SHALL abort the rebase and return a non-zero exit code if the rebase onto `origin/main` fails.

#### Scenario: Rebase fails due to conflicts
- **WHEN** `git rebase origin/main` fails
- **THEN** the function SHALL run `git rebase --abort`, log an error message, and return exit code 1

#### Scenario: Rebase succeeds
- **WHEN** `git rebase origin/main` succeeds
- **THEN** the function SHALL return exit code 0 (existing behavior)

### Requirement: git pull --rebase error logging
The `git pull --rebase` in `implement-ticket.sh` SHALL log an error and abort the rebase on failure instead of silently continuing with `|| true`.

#### Scenario: git pull --rebase fails
- **WHEN** `git pull --rebase` fails before the final push
- **THEN** the script SHALL log an error, run `git rebase --abort`, and continue to the push step
