## ADDED Requirements

### Requirement: Warn about unexpected commits on feature branch
A `validate_branch_commits` helper SHALL check all commits between `origin/main` and `HEAD` and log a warning for any commit whose message does not contain `#<issue_number>`, `openspec`, or `chore:`.

#### Scenario: Branch contains unrelated commits
- **WHEN** the branch has commits not referencing the expected issue number
- **THEN** the helper SHALL log a WARNING to stderr listing each unexpected commit hash and subject

#### Scenario: All commits are relevant
- **WHEN** all commits on the branch reference the expected issue number, `openspec`, or `chore:`
- **THEN** the helper SHALL produce no output

### Requirement: Validation called before push
The `validate_branch_commits` helper SHALL be called in `plan-ticket.sh` (after sync, before push) and in `implement-ticket.sh` (before the final push).

#### Scenario: Validation runs in plan-ticket.sh
- **WHEN** the planning script syncs and is about to push
- **THEN** `validate_branch_commits` SHALL be called with the issue number

#### Scenario: Validation runs in implement-ticket.sh
- **WHEN** the implementation script is about to push
- **THEN** `validate_branch_commits` SHALL be called with the issue number
