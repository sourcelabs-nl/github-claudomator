## Why

Claude Code runs inside Docker containers with `--dangerously-skip-permissions`, giving it unrestricted tool access. Currently these containers have no network restrictions, no capability dropping, no resource limits, and a fully writable filesystem. A misbehaving or compromised Claude process could exfiltrate source code or credentials to arbitrary endpoints, exhaust host resources, or tamper with system binaries inside the container.

## What Changes

- Add a Squid forward proxy as a Docker Compose sidecar that enforces a domain allowlist for all container egress traffic
- Add a configurable domain allowlist file (`docker/allowlist.txt`) that Squid uses to filter outbound HTTPS requests
- Harden all Claude containers with: `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--read-only` filesystem with tmpfs mounts for writable paths
- Add configurable resource limits per container: memory (default 4GB), CPU (default 2), PID limit (default 256)
- Extend `config.yaml` with `isolation.docker.security` and `isolation.docker.resources` configuration sections
- Pass `HTTP_PROXY`/`HTTPS_PROXY` environment variables to Claude containers so all HTTP traffic routes through the proxy
- Update `docker-exec.sh` to apply security flags and proxy configuration
- Update README.md to document the new security controls, the allowlist, and how to customize them

## Capabilities

### New Capabilities
- `docker-network-proxy`: Forward proxy (Squid) sidecar with configurable domain allowlist for restricting container egress traffic
- `docker-container-security`: Container hardening controls (capability dropping, read-only filesystem, no-new-privileges, resource limits)

### Modified Capabilities
- `isolation-modes`: Docker isolation mode gains security flags, resource limits, and proxy integration on container creation
- `docker-container-reuse`: Persistent container creation gains security flags, proxy env vars, and resource limits

## Impact

- **Scripts**: `docker-exec.sh` gains security flags and proxy env vars in both persistent and ephemeral container paths
- **Config**: `config.yaml` schema extended with `isolation.docker.security` and `isolation.docker.resources`; `dashboard/src/lib/config.ts` updated to parse new fields
- **Docker**: New `docker/squid.conf` and `docker/allowlist.txt` files; `docker-compose.yml` gains a `squid` service
- **README.md**: New section documenting container hardening and allowlist management
