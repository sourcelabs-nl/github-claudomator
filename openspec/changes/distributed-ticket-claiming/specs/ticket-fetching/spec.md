## MODIFIED Requirements

### Requirement: Import tickets with description
The system SHALL add fetched tickets to the database in `ready` state (instead of `queued`), storing the GitHub issue body as the ticket description and the repo's OpenSpec availability. Already-imported tickets SHALL have their title, description, and `openspec_available` updated from the latest data. Scan SHALL NOT trigger auto-assessment.

#### Scenario: New tickets imported as ready
- **WHEN** tickets are fetched from GitHub
- **THEN** new tickets are inserted into the database with state `ready`, their issue body stored as description, and `openspec_available` set based on whether the target repo contains an `openspec/` directory
- **AND** no assessment is triggered

#### Scenario: Existing tickets updated
- **WHEN** a ticket already exists in the database
- **THEN** its title, description, and `openspec_available` are updated with the latest data

#### Scenario: Existing ready tickets remain ready
- **WHEN** an existing ticket is in `ready` state on scan
- **THEN** it stays in `ready` state and is NOT auto-assessed

### Requirement: Auto-archive tickets removed from Ready column
On refresh, the system SHALL check all pre-work tickets (`ready`, `assessing`, `assessed`, `needs_clarification`) against the current Ready column. Tickets in `ready` state that are no longer present in the Ready column SHALL transition to `unavailable` state. Tickets in other pre-work states that are no longer in the Ready column SHALL be archived as before.

#### Scenario: Ready ticket removed from Ready column
- **WHEN** a ticket in `ready` state is no longer in the Ready column on refresh
- **THEN** it transitions to `unavailable` state

#### Scenario: Assessing ticket removed from Ready column
- **WHEN** a ticket in `assessing` state is no longer in the Ready column on refresh
- **THEN** it is archived (existing behavior)

#### Scenario: Active tickets not affected
- **WHEN** a ticket is in an active or post-work state (`planning`, `implementing`, `implemented`, etc.)
- **THEN** it is NOT auto-archived or marked unavailable, even if it is no longer in the Ready column

### Requirement: Configuration via config.yaml
The system SHALL read target repo URLs, project numbers, column name mappings, pipeline settings, dashboard port, and instance identity from `config.yaml` at the project root. Multiple targets are configured as a `targets:` array, where each entry specifies `repo`, `project_number`, `project_name` (optional), and `columns` with keys `ready` and `in_progress`. A single `target:` (singular) entry is also accepted for backward compatibility. Pipeline settings include `max_concurrent_pipelines` (default 3), `max_impl_attempts` (default 3), and `max_verify_attempts` (default 2). The top-level `instance_id` field is required.

#### Scenario: Valid config with instance_id
- **WHEN** `config.yaml` contains `instance_id: "team-a"` and a `targets` array
- **THEN** the system uses the instance ID for claim operations and the targets for project board queries

#### Scenario: Config example
```yaml
instance_id: "team-a"
targets:
  - repo: "org/repo"
    project_name: "My Project"
    project_number: 4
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
