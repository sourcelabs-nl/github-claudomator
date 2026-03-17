# Feedback Action

## Purpose
Allow users to provide free-form feedback on active tickets, posting it as a GitHub comment and running Claude Code in the ticket's worktree to apply the feedback.

## Requirements

### Requirement: Accept user feedback via API
The dashboard SHALL provide a `POST /api/feedback` endpoint that accepts a ticket ID and feedback text. The endpoint SHALL validate that the ticket exists and is not in a terminal state (`archived` or `dismissed`).

#### Scenario: Valid feedback submitted
- **WHEN** a POST request is sent with a valid ticket ID and non-empty feedback text
- **THEN** the endpoint returns success

#### Scenario: Feedback on terminal ticket rejected
- **WHEN** a POST request targets a ticket in `archived` or `dismissed` state
- **THEN** the endpoint returns an error

### Requirement: Post feedback as GitHub issue comment
The endpoint SHALL post the feedback as a comment on the GitHub issue with a "## Automation: User Feedback" heading. Comment posting failures are logged but do not block the feedback action.

#### Scenario: Feedback posted to GitHub
- **WHEN** feedback is submitted for a ticket
- **THEN** a comment is posted on the GitHub issue with the feedback text

#### Scenario: GitHub comment fails gracefully
- **WHEN** posting the comment to GitHub fails
- **THEN** the error is logged and the feedback action continues

### Requirement: Run Claude Code with feedback in worktree
The endpoint SHALL spawn `scripts/feedback-ticket.sh` asynchronously to run Claude Code with the feedback text in the ticket's existing worktree. The script requires an active worktree — it fails if no worktree exists. Any changes Claude makes are committed and pushed.

#### Scenario: Claude applies feedback in worktree
- **WHEN** the feedback script runs in a valid worktree
- **THEN** Claude Code processes the feedback
- **AND** any file changes are committed and pushed

#### Scenario: No worktree exists
- **WHEN** the feedback script runs but no worktree exists for the ticket
- **THEN** the script returns an error indicating a worktree is required

#### Scenario: No changes needed
- **WHEN** Claude processes the feedback but makes no file changes
- **THEN** the script completes successfully with no commit

### Requirement: Log and notify feedback events
The endpoint SHALL append a "User Feedback" stage divider to the ticket's logs and create a notification. On completion, a success or failure notification is created.

#### Scenario: Feedback logged
- **WHEN** feedback is submitted
- **THEN** a stage divider is appended and a notification is created

#### Scenario: Feedback completion notified
- **WHEN** the feedback script completes
- **THEN** a notification is created indicating success or failure
