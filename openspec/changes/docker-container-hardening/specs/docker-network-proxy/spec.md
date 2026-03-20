## ADDED Requirements

### Requirement: Squid forward proxy restricts container egress

The system SHALL include a Squid forward proxy container that filters all outbound HTTP/HTTPS traffic from Claude containers against a configurable domain allowlist. The proxy SHALL be defined as a service in `docker-compose.yml`.

#### Scenario: Allowed domain passes through proxy
- **WHEN** a Claude container makes an HTTPS request to `registry.npmjs.org`
- **AND** `registry.npmjs.org` is listed in the allowlist
- **THEN** the proxy SHALL forward the request and return the response

#### Scenario: Blocked domain rejected by proxy
- **WHEN** a Claude container makes an HTTPS request to `evil-server.com`
- **AND** `evil-server.com` is not listed in the allowlist
- **THEN** the proxy SHALL reject the request with an HTTP 403 response

#### Scenario: Proxy runs as Docker Compose service
- **WHEN** `docker compose up` is run
- **THEN** a `squid` service SHALL start alongside the dashboard
- **AND** the Squid container SHALL be the only container with direct internet access

### Requirement: Configurable domain allowlist

The system SHALL maintain a domain allowlist file at `docker/allowlist.txt` with one domain per line. The file SHALL be mounted into the Squid container. Domains prefixed with `.` SHALL match all subdomains.

#### Scenario: Default allowlist contains required domains
- **WHEN** the project is deployed for the first time
- **THEN** `docker/allowlist.txt` SHALL contain at minimum:
  - `registry.npmjs.org` (npm)
  - `repo1.maven.org` (Maven Central)
  - `repo.maven.apache.org` (Maven Central mirror)
  - `repo.spring.io` (Spring repositories)
  - `github.com` (git operations)
  - `api.github.com` (GitHub API)
  - `.githubusercontent.com` (GitHub raw content)
  - `api.anthropic.com` (Claude API)
  - `auth.anthropic.com` (Claude OAuth)
  - `console.anthropic.com` (Claude console)
  - `docs.anthropic.com` (Claude documentation)

#### Scenario: Allowlist updated without rebuild
- **WHEN** a user edits `docker/allowlist.txt` and runs `docker compose restart squid`
- **THEN** the Squid proxy SHALL apply the updated allowlist
- **AND** Claude containers SHALL NOT need to restart

### Requirement: Claude containers route traffic through proxy

All Claude containers (both persistent and ephemeral) SHALL have `HTTP_PROXY` and `HTTPS_PROXY` environment variables set to the Squid proxy's address when running inside the Docker Compose network.

#### Scenario: Proxy env vars set on persistent container
- **WHEN** a persistent Claude container is created via `docker-exec.sh`
- **AND** the dashboard is running via Docker Compose with a `squid` service
- **THEN** `HTTP_PROXY=http://squid:3128` and `HTTPS_PROXY=http://squid:3128` SHALL be set as container environment variables

#### Scenario: Proxy env vars set on ephemeral container
- **WHEN** an ephemeral Claude container is created for assessment
- **AND** the dashboard is running via Docker Compose with a `squid` service
- **THEN** `HTTP_PROXY` and `HTTPS_PROXY` SHALL be set as container environment variables

#### Scenario: No proxy in bare-metal mode
- **WHEN** the dashboard runs on bare metal (not via Docker Compose)
- **THEN** `HTTP_PROXY` and `HTTPS_PROXY` SHALL NOT be set on Claude containers
- **AND** containers SHALL have unrestricted network access (existing behavior)

### Requirement: Squid configuration

The Squid proxy SHALL use a configuration file at `docker/squid.conf` that references the allowlist and permits only CONNECT (HTTPS tunneling) to listed domains on standard ports.

#### Scenario: Only CONNECT method allowed for HTTPS
- **WHEN** a Claude container makes an HTTPS request
- **THEN** Squid SHALL handle it via the CONNECT method (tunneling)
- **AND** SHALL only allow CONNECT to ports 443 and 8443

#### Scenario: Direct HTTP requests filtered
- **WHEN** a Claude container makes an HTTP request
- **THEN** Squid SHALL check the domain against the allowlist
- **AND** SHALL deny requests to unlisted domains
