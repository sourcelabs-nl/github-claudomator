## ADDED Requirements

### Requirement: start.sh PID file tracks the actual Next.js process
The `start.sh` script SHALL launch `npx next dev` without piping through intermediate commands, so that `$!` captures the PID of the actual Next.js process. The PID file SHALL contain the PID of the `npx next dev` process, not a downstream filter process.

#### Scenario: PID file contains Next.js process PID
- **WHEN** `start.sh` launches the dashboard
- **THEN** the PID written to `.dashboard.pid` is the PID of the `npx next dev` process
- **AND** `stop.sh` can terminate the Next.js server by killing this PID

#### Scenario: No orphan processes after stop
- **WHEN** `stop.sh` is run after `start.sh`
- **THEN** no Next.js or node processes remain running on the dashboard port
