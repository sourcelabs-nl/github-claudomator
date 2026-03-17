## ADDED Requirements

### Requirement: Instance identity configuration
The system SHALL require an `instance_id` field in `config.yaml` at the top level. This identifier is used in claim comments, GitHub issue assignments, and dashboard display. The value MUST be a non-empty string.

#### Scenario: Valid instance_id configured
- **WHEN** `config.yaml` contains `instance_id: "team-a"`
- **THEN** the system uses `"team-a"` as the instance identifier in all claim operations

#### Scenario: Missing instance_id
- **WHEN** `config.yaml` does not contain an `instance_id` field
- **THEN** the dashboard SHALL fail to start with a clear error message indicating that `instance_id` is required

### Requirement: Claim ticket via API
The dashboard SHALL provide a `POST /api/claim` endpoint that accepts `{ issue_number, repo }` and executes the distributed claim protocol. On success, the ticket transitions from `ready` to `assessing` and assessment begins. On conflict, the endpoint returns HTTP 409 with information about the competing claimant.

#### Scenario: Successful claim
- **WHEN** a user clicks [Claim] on a `ready` ticket
- **THEN** the system posts a claim comment, waits 3 seconds, verifies it has the earliest claim, assigns the issue, moves it to In Progress, and starts assessment

#### Scenario: Claim conflict
- **WHEN** two instances attempt to claim the same ticket simultaneously
- **THEN** the instance with the higher (later) comment ID deletes its claim comment
- **AND** receives HTTP 409 with the competing instance's identity

#### Scenario: Claim on non-ready ticket
- **WHEN** a claim request is made for a ticket not in `ready` state
- **THEN** the endpoint returns HTTP 400

### Requirement: GitHub claim comment protocol
The claim protocol SHALL post a comment containing a machine-readable HTML marker `<!-- claudomator-claim:INSTANCE_ID:TIMESTAMP -->` followed by a human-readable body. After posting, the system SHALL wait 3 seconds, then fetch all comments on the issue to check for competing claims.

#### Scenario: Claim comment format
- **WHEN** instance `"team-a"` claims issue #42
- **THEN** a comment is posted with the marker `<!-- claudomator-claim:team-a:1710000000 -->` and a visible body indicating the claim

#### Scenario: Earliest claim wins
- **WHEN** multiple claim comments exist on an issue
- **THEN** the comment with the lowest GitHub comment ID is the winner

#### Scenario: Loser cleans up
- **WHEN** an instance determines it lost the claim race
- **THEN** it deletes its own claim comment from the issue

### Requirement: Claim comment repurposed as assessment comment
The claim comment SHALL be updated in-place to become the assessment comment when assessment completes. The comment ID SHALL be stored as `assessment_comment_id` on the ticket record.

#### Scenario: Claim comment becomes assessment
- **WHEN** assessment completes for a claimed ticket
- **THEN** the original claim comment body is replaced with the full assessment result
- **AND** the comment ID is stored as `assessment_comment_id`

#### Scenario: Assessment failure preserves claim comment
- **WHEN** assessment fails or the ticket becomes blocked
- **THEN** the claim comment is updated to reflect the failure rather than deleted

### Requirement: Assign issue on claim
The system SHALL assign the GitHub issue to the Claudomator GitHub user when a ticket is successfully claimed. This provides a visible signal on GitHub that the issue is being worked on.

#### Scenario: Issue assigned on successful claim
- **WHEN** a ticket is successfully claimed
- **THEN** the issue is assigned to the configured GitHub user via the GitHub API

#### Scenario: Assignment failure is non-blocking
- **WHEN** the GitHub assignment API call fails
- **THEN** the claim still proceeds — assignment is best-effort
- **AND** a warning notification is created

### Requirement: Move to In Progress on claim
The system SHALL move the ticket to the "In Progress" column on the GitHub project board when a ticket is successfully claimed.

#### Scenario: Ticket moved to In Progress on claim
- **WHEN** a ticket is successfully claimed
- **THEN** it is moved to the configured `in_progress` column on the project board

#### Scenario: Board move failure is non-blocking
- **WHEN** the project board move fails
- **THEN** the claim still proceeds — the move is best-effort
- **AND** a warning notification is created
