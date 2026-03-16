## ADDED Requirements

### Requirement: Start and stop scripts read dashboard port from config
The `start.sh` and `stop.sh` scripts SHALL read the `dashboard.port` value from `config.yaml` and use it instead of hardcoding port 3000. If `config.yaml` is missing or does not contain a `port:` value, the scripts SHALL default to port 3000.

#### Scenario: start.sh uses configured port
- **WHEN** `config.yaml` contains `dashboard.port: 4000`
- **THEN** `start.sh` starts the Next.js dev server on port 4000 via `--port`
- **AND** the startup message displays `http://localhost:4000`

#### Scenario: stop.sh uses configured port for fallback kill
- **WHEN** `config.yaml` contains `dashboard.port: 4000`
- **THEN** `stop.sh` uses `lsof -ti :4000` for its fallback process kill
- **AND** the echo message references port 4000

#### Scenario: Default port when config is missing
- **WHEN** `config.yaml` does not exist
- **THEN** both scripts default to port 3000

#### Scenario: Default port when value is empty
- **WHEN** `config.yaml` exists but does not contain a `port:` line
- **THEN** both scripts default to port 3000
