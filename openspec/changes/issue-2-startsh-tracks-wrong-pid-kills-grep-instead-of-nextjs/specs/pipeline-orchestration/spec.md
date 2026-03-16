## MODIFIED Requirements

### Requirement: Start and stop scripts
The system SHALL provide `start.sh` and `stop.sh` scripts to manage the dashboard process. Logs SHALL be written to `dashboard.log`. The start script SHALL stop any existing instance before starting. The start script SHALL run `npx next dev` directly as a background process (without piping through intermediate commands) so that `$!` captures the PID of the actual Next.js process. The stop script SHALL kill the tracked process and fall back to killing any process on port 3000.

#### Scenario: Start dashboard
- **WHEN** the user runs `./start.sh`
- **THEN** any existing instance is stopped first
- **AND** the dashboard starts in the background and logs to `dashboard.log`

#### Scenario: PID file tracks Next.js process
- **WHEN** `start.sh` launches the dashboard
- **THEN** the PID written to `.dashboard.pid` is the PID of the `npx next dev` process, not an intermediate filter process

#### Scenario: Stop dashboard
- **WHEN** the user runs `./stop.sh`
- **THEN** the tracked process is killed (including child processes)
- **AND** as a fallback, any process still on port 3000 is killed

#### Scenario: Orphaned server cleanup
- **WHEN** the PID file is stale or missing but a process is running on port 3000
- **THEN** `./stop.sh` kills it via the port fallback
