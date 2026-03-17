# Ticket Planning

## Purpose
Generate an implementation plan for assessed tickets by creating OpenSpec artifacts in an isolated worktree and publishing them as a draft PR for review.

## Requirements

### Requirement: Clean worktree for each ticket
The system SHALL clean up any pre-existing worktree and local branch before creating a fresh worktree at `work/worktrees/<change-name>/` branching from the default branch. If a remote branch already exists, the worktree is created tracking that branch (reusing previous work). This ensures isolation and enables parallel processing.

#### Scenario: Pre-existing worktree is cleaned up
- **WHEN** planning starts for a ticket that already has a worktree
- **THEN** the existing worktree is removed (`git worktree remove --force`) and the local branch is deleted before creating a fresh one

#### Scenario: Fresh worktree created from default branch
- **WHEN** planning starts for a ticket with no existing remote branch
- **THEN** a new worktree is created at `work/worktrees/issue-<number>-<kebab-title>/` with branch `automation/issue-<number>-<kebab-title>` from the default branch

#### Scenario: Existing remote branch reused
- **WHEN** planning starts and the remote branch `automation/issue-<N>-<name>` already exists on origin
- **THEN** the worktree is created tracking the existing remote branch (preserving previous work)

### Requirement: Generate OpenSpec plan using Claude Code headless
The system SHALL invoke Claude Code in headless mode (`claude -p`) from the ticket's worktree, running `/openspec-ff-change` with the ticket description to produce OpenSpec artifacts (proposal, design, specs, tasks). The assessment summary from the previous stage is injected into the prompt so Claude builds on the prior analysis.

#### Scenario: Successful plan generation
- **WHEN** a ticket is planned
- **THEN** Claude Code creates OpenSpec change artifacts in the worktree's `openspec/changes/` directory

#### Scenario: Planning raises doubts
- **WHEN** Claude Code cannot produce artifacts
- **THEN** the ticket state is set to `needs_clarification` with details

#### Scenario: Clarity check stops planning early
- **WHEN** Claude determines the ticket is unclear during planning
- **THEN** it returns a `needs_clarification` JSON instead of generating artifacts
- **AND** the planning script detects this and propagates the status

### Requirement: Assessment output passed to planning
The planning prompt SHALL include the assessment summary from the previous stage. This ensures Claude builds on verified codebase understanding (file references, implementation steps, assumptions) rather than re-reading the issue from scratch.

#### Scenario: Assessment summary injected
- **WHEN** planning starts for a ticket with an assessment summary
- **THEN** the assessment summary is included in the Claude prompt

### Requirement: Include issue screenshots in planning
The system SHALL extract image URLs from the issue body (markdown image syntax and HTML `<img>` tags), download them to a temporary directory, and instruct Claude to read them during planning. Images are cleaned up after planning completes and are never committed to the repository.

#### Scenario: Issue with screenshots
- **WHEN** an issue body contains images
- **THEN** the images are downloaded to a temp directory and Claude is instructed to view them before planning

#### Scenario: Images not committed
- **WHEN** images are downloaded for planning
- **THEN** they are stored in a temp directory outside the worktree and cleaned up after Claude finishes

### Requirement: Create or reuse draft PR with plan artifacts
The system SHALL commit the OpenSpec artifacts, push the branch, and create a draft PR on GitHub — or reuse an existing PR if one already exists for the branch (e.g. after re-assessment and re-planning). The PR body SHALL explain how to review the plan by pointing to the proposal, design, tasks, and specs files.

#### Scenario: Draft PR created
- **WHEN** planning completes successfully and no PR exists for the branch
- **THEN** a draft PR is created with the OpenSpec artifacts visible in the diff
- **AND** the PR body explains which files to review

#### Scenario: Existing PR reused
- **WHEN** planning completes successfully and a PR already exists for the branch
- **THEN** the existing PR URL is reused instead of attempting to create a new one
- **AND** the new commits are visible in the existing PR

### Requirement: Post plan notification to GitHub issue
The system SHALL post a comment on the GitHub issue with a link to the draft PR when planning completes.

#### Scenario: Plan comment posted
- **WHEN** a draft PR is created
- **THEN** a comment is added to the GitHub issue linking to the PR

### Requirement: Rebase worktree onto latest default branch before planning
After creating or reusing the worktree, the planning script SHALL rebase onto `origin/main` (via the shared `sync_with_main` helper in `common.sh`) so that the plan is always based on the latest codebase. This prevents plans from being generated against stale code that has since changed on main.

#### Scenario: Main branch has advanced since worktree creation
- **WHEN** the worktree branch was created from an older commit on main
- **THEN** `sync_with_main` rebases the branch onto the latest `origin/main` before planning begins

### Requirement: Prune stale remote-tracking branches before planning
The planning script SHALL fetch with `--prune` to remove stale remote-tracking refs. Without pruning, deleted remote branches still appear to exist locally, causing false branch existence detection.

#### Scenario: Remote branch was deleted but ref remains
- **WHEN** a remote branch was deleted (e.g., via restart) but the local remote-tracking ref still exists
- **THEN** `git fetch --prune` removes the stale ref before the existence check
