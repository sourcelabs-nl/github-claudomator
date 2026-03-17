# Ticket Fetching

## Purpose
Fetch tickets from a GitHub Project (v2) board, import them into the local database, manage repository cloning, and handle project board status updates.
## Requirements
### Requirement: Fetch tickets from GitHub Project board
The system SHALL read tickets from a configured GitHub Project (v2) board's "Ready" column using the `gh project item-list` CLI command. It SHALL return the issue number, title, body, and comment thread for each ticket.

#### Scenario: Tickets exist in Ready column
- **WHEN** the fetch runs against a configured project board
- **THEN** it returns a list of issues in the "Ready" column, each containing issue number, title, body, and comments

#### Scenario: No tickets in Ready column
- **WHEN** the fetch runs and the "Ready" column is empty
- **THEN** it returns an empty list

### Requirement: Import tickets with description
The system SHALL add fetched tickets to the database in `queued` state, storing the GitHub issue body as the ticket description and the repo's OpenSpec availability. Already-imported tickets SHALL have their title, description, and `openspec_available` updated from the latest data.

#### Scenario: New tickets imported as queued with openspec_available
- **WHEN** tickets are fetched from GitHub
- **THEN** new tickets are inserted into the database with state `queued`, their issue body stored as description, and `openspec_available` set based on whether the target repo contains an `openspec/` directory

#### Scenario: Existing tickets updated with openspec_available
- **WHEN** a ticket already exists in the database
- **THEN** its title, description, and `openspec_available` are updated with the latest data

#### Scenario: Queued tickets re-assessed on scan
- **WHEN** an existing ticket is in `queued` state (e.g. after a restart)
- **THEN** it is picked up for automatic assessment alongside newly imported tickets

### Requirement: Fetch single issue
The system SHALL provide a `fetchIssue` function that fetches a single issue by number from GitHub, independent of the project board. This is used for re-assessment, planning start, and sync operations to ensure the latest issue data is passed to Claude.

#### Scenario: Single issue fetched for re-assessment
- **WHEN** the user triggers re-assessment
- **THEN** the latest issue body and comments are fetched directly from GitHub before passing to the assessment script

### Requirement: Auto-archive tickets removed from Ready column
On refresh, the system SHALL check all pre-work tickets (`queued`, `assessing`, `assessed`, `needs_clarification`) against the current Ready column. Tickets no longer present in the Ready column are automatically archived.

#### Scenario: Ticket removed from Ready column
- **WHEN** a ticket in a pre-work state is no longer in the Ready column on refresh
- **THEN** it is archived with a notification

#### Scenario: Active tickets not affected
- **WHEN** a ticket is in an active or post-work state (`planning`, `implementing`, `implemented`, etc.)
- **THEN** it is NOT auto-archived, even if it is no longer in the Ready column

### Requirement: Clone or update target repository
The system SHALL clone the target repository into `work/<repo-name>/` if it does not exist, or fetch the latest changes if it already exists. This base clone is used as the origin for git worktrees.

#### Scenario: First run for a repo
- **WHEN** the target repo has not been cloned yet
- **THEN** the system clones it into `work/<repo-name>/`

#### Scenario: Subsequent run for a repo
- **WHEN** the target repo already exists in `work/<repo-name>/`
- **THEN** the system fetches the latest changes

### Requirement: Configuration via config.yaml
The system SHALL read target repo URLs, project numbers, column name mappings, pipeline settings, and dashboard port from `config.yaml` at the project root. Multiple targets are configured as a `targets:` array, where each entry specifies `repo`, `project_number`, `project_name` (optional), and `columns` with keys `ready` and `in_progress`. A single `target:` (singular) entry is also accepted for backward compatibility. Pipeline settings include `max_concurrent_pipelines` (default 3), `max_impl_attempts` (default 3), and `max_verify_attempts` (default 2).

#### Scenario: Valid config with multiple targets
- **WHEN** `config.yaml` contains a `targets` array with entries containing `repo`, `project_number`, `columns.ready`, and `columns.in_progress`
- **THEN** the system uses these values to query the correct project boards and move tickets between columns

#### Scenario: Backward-compatible single target config
- **WHEN** `config.yaml` contains a single `target:` entry instead of `targets:` array
- **THEN** the system treats it as a single-element targets array

#### Scenario: Config example
```yaml
targets:
  - repo: "org/repo"
    project_name: "My Project"
    project_number: 4
    columns:
      ready: "Ready"
      in_progress: "In progress"
  - repo: "org/other-repo"
    project_name: "Other Project"
    project_number: 5
    columns:
      ready: "Ready"
      in_progress: "In progress"
pipeline:
  max_concurrent_pipelines: 3
  max_impl_attempts: 3
  max_verify_attempts: 2
dashboard:
  port: 3000
```

### Requirement: Fetch includes project item IDs
The `gh project item-list` output SHALL include the project item ID for each issue, enabling the system to update the item's status on the project board.

#### Scenario: Item IDs returned
- **WHEN** tickets are fetched from the project board
- **THEN** each issue includes its project item ID

### Requirement: Find project item ID by issue number
The system SHALL provide a `findProjectItemId` function that queries the project board for a specific issue's item ID, used when the item ID is not cached from the initial fetch.

#### Scenario: Item ID looked up for existing ticket
- **WHEN** a ticket needs to be moved on the project board but has no cached item ID
- **THEN** the system queries the project board to find the item ID

### Requirement: Add individual ticket from Ready column
The dashboard SHALL provide a `POST /api/add-ticket` endpoint that adds a single issue (by number and repo) from the project board's Ready column. The endpoint fetches all Ready column issues, finds the matching issue, and upserts it into the database in `queued` state.

#### Scenario: Ticket added from Ready column
- **WHEN** a POST request is sent with a valid `issue_number` and `repo`
- **THEN** the issue is fetched from the Ready column and added to the database in `queued` state
- **AND** a notification is created

#### Scenario: Issue not in Ready column
- **WHEN** the specified issue is not found in the Ready column
- **THEN** the endpoint returns a 404 error

### Requirement: Move ticket to "In Progress" on project board
The system SHALL move a ticket's status on the GitHub Project board to the configured `in_progress` column when the user clicks "Plan" (from `assessed` or `blocked` state). This uses `gh project` CLI commands to update the item's Status field.

#### Scenario: Ticket moved to In Progress
- **WHEN** the user clicks "Plan" on an assessed or blocked ticket
- **THEN** the ticket is moved to the "In Progress" column on the GitHub Project board

#### Scenario: Move fails gracefully
- **WHEN** the project board update fails (e.g., permissions, network)
- **THEN** planning still proceeds — the move is best-effort
- **AND** a warning notification is created for the ticket so the failure is visible on the dashboard

