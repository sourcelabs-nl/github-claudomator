## ADDED Requirements

### Requirement: Clean worktree for each ticket
The system SHALL clean up any pre-existing worktree and local branch before creating a fresh worktree at `work/worktrees/<change-name>/` branching from the default branch. This ensures a clean slate and isolates each ticket's work for parallel processing.

#### Scenario: Pre-existing worktree is cleaned up
- **WHEN** planning starts for a ticket that already has a worktree
- **THEN** the existing worktree is removed (`git worktree remove --force`) and the local branch is deleted before creating a fresh one

#### Scenario: Fresh worktree created
- **WHEN** planning starts for a ticket
- **THEN** a new worktree is created at `work/worktrees/issue-<number>-<kebab-title>/` with branch `automation/issue-<number>-<kebab-title>` from the default branch

### Requirement: Generate OpenSpec plan using Claude Code headless
The system SHALL invoke Claude Code in headless mode (`claude -p`) from the ticket's worktree, running `/opsx:ff` with the ticket description to produce OpenSpec artifacts (proposal, design, specs, tasks).

#### Scenario: Successful plan generation
- **WHEN** a ticket is planned
- **THEN** Claude Code creates OpenSpec change artifacts in the worktree's `openspec/changes/` directory

#### Scenario: Planning raises doubts
- **WHEN** Claude Code cannot produce artifacts
- **THEN** the ticket state is set to `needs_clarification` with details

### Requirement: Include issue screenshots in planning
The system SHALL extract image URLs from the issue body (markdown image syntax), download them to a temporary directory, and instruct Claude to read them during planning. Images are cleaned up after planning completes and are never committed to the repository.

#### Scenario: Issue with screenshots
- **WHEN** an issue body contains markdown images (`![...](url)`)
- **THEN** the images are downloaded to a temp directory and Claude is instructed to view them before planning

#### Scenario: Images not committed
- **WHEN** images are downloaded for planning
- **THEN** they are stored in a temp directory outside the worktree and cleaned up after Claude finishes

### Requirement: Create draft PR with plan artifacts
The system SHALL commit the OpenSpec artifacts, push the branch, and create a draft PR on GitHub. The PR body SHALL explain how to review the plan by pointing to the proposal, design, tasks, and specs files.

#### Scenario: Draft PR created
- **WHEN** planning completes successfully
- **THEN** a draft PR is created with the OpenSpec artifacts visible in the diff
- **AND** the PR body explains which files to review

### Requirement: Post plan notification to GitHub issue
The system SHALL post a plain text comment on the GitHub issue with a link to the draft PR. Comments SHALL use plain text only — no markdown formatting. The comment body is passed via stdin (`--body-file -`) to avoid shell escaping issues.

#### Scenario: Plan comment posted
- **WHEN** a draft PR is created
- **THEN** a plain text comment is added to the GitHub issue linking to the PR

#### Scenario: Comment uses plain text
- **WHEN** a comment is posted to a GitHub issue
- **THEN** it contains no markdown headers, bold, or other formatting

### Requirement: Prune stale remote-tracking branches before planning
The planning script SHALL fetch with `--prune` to remove stale remote-tracking refs. Without pruning, deleted remote branches still appear to exist locally, causing false "branch already exists" errors.

#### Scenario: Remote branch was deleted but ref remains
- **WHEN** a remote branch was deleted (e.g., via restart) but the local remote-tracking ref still exists
- **THEN** `git fetch --prune` removes the stale ref before the existence check

### Requirement: Fail early if remote branch exists
The planning script SHALL check if the remote branch already exists before creating a worktree. If it does, the script fails with an error telling the user to delete the remote branch manually on GitHub.

#### Scenario: Remote branch already exists
- **WHEN** planning starts and the remote branch `automation/issue-<N>-<name>` already exists on origin
- **THEN** the script outputs an error and exits without creating a worktree
- **AND** the error message tells the user to delete the branch on GitHub
