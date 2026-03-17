## MODIFIED Requirements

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
