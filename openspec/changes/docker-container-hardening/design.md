## Context

Claude Code containers currently run with Docker's default security posture: full internet access, default Linux capabilities, writable filesystem, and no resource limits. The pipeline runs on macOS with Docker Desktop, where containers execute inside a Linux VM. Up to 3 containers may run concurrently on a 32GB Mac.

The existing `docker-exec.sh` script handles both persistent (worktree steps) and ephemeral (assessment) containers. Security flags and proxy configuration must be applied in both paths.

## Goals / Non-Goals

**Goals:**
- Restrict container egress to an explicit domain allowlist via a forward proxy
- Harden containers against privilege escalation and filesystem tampering
- Limit resource consumption per container
- Make all security settings configurable so restrictions can be loosened when needed

**Non-Goals:**
- Custom seccomp profiles (Docker's default is sufficient)
- User namespace remapping (Docker Desktop's VM provides equivalent isolation)
- Restricting what data is sent to allowed domains (the proxy filters by domain, not content)

## Decisions

### Network restriction via Squid forward proxy

**Decision:** Run a Squid proxy as a sidecar container. Claude containers route all HTTP/HTTPS traffic through it via `HTTP_PROXY`/`HTTPS_PROXY` env vars. Squid filters requests against a domain allowlist file.

**Alternatives considered:**
- **iptables rules on host:** Fragile with CDN IPs that change. Differs between macOS and Linux. Rejected.
- **Docker `--internal` network + no internet:** Too restrictive, Claude needs to download dependencies during builds. Rejected.
- **`--network=none`:** Blocks all networking including host access, breaks dashboard hooks communication. Rejected.

**Why Squid:** Battle-tested, supports domain-based HTTPS filtering (via `ssl_bump` or `CONNECT` method allowlisting), runs as a lightweight container, config is a simple text file.

**Proxy routing:** Claude containers connect to the proxy via Docker's internal network using the service name `squid`. The proxy is the only container with external network access. The `host.docker.internal` route for dashboard hooks does not go through the proxy (it's a direct Docker network route).

**Bare metal note:** The Squid sidecar is only used when the dashboard itself runs via `docker compose`. For bare-metal deployments with `isolation.mode: docker`, the proxy is not available since there's no compose network. In that case, the proxy env vars are not set and containers have unrestricted network access (same as today). A future enhancement could add proxy support for bare-metal mode.

### Container security flags

**Decision:** Apply three security flags to all Claude containers:
- `--cap-drop=ALL`: Remove all Linux capabilities. Claude only needs basic file I/O and network access, no special kernel privileges.
- `--security-opt=no-new-privileges`: Prevent privilege escalation via setuid binaries.
- `--read-only`: Make the container root filesystem read-only. Writable paths are explicitly mounted.

**Writable paths (tmpfs mounts):**
- `/tmp` (build tools temp files)
- `/home/claude` (Claude config, local state)

These are in addition to the existing volume mounts (worktree, `.m2`, `.npm`, credentials).

### Resource limits

**Decision:** Apply per-container resource limits, configurable via `config.yaml`:
- `--memory=4g` (default)
- `--cpus=2` (default)
- `--pids-limit=256` (default)

These are conservative defaults for 3 concurrent containers on a 32GB Mac (12GB total container memory, leaves 20GB for macOS + Docker Desktop).

### Configuration structure

**Decision:** Extend the existing `isolation.docker` config section:

```yaml
isolation:
  mode: "docker"
  docker:
    image: "automation-claude:latest"
    cache_mounts:
      - "~/.m2:/home/claude/.m2"
      - "~/.npm:/home/claude/.npm"
    security:
      cap_drop_all: true
      no_new_privileges: true
      read_only: true
    resources:
      memory: "4g"
      cpus: "2"
      pids_limit: 256
```

All security and resource fields have sensible defaults, so existing `config.yaml` files work without changes.

### Allowlist file location

**Decision:** The allowlist lives at `docker/allowlist.txt`, one domain per line. It is mounted into the Squid container. Changes require restarting only the Squid container (`docker compose restart squid`), not rebuilding anything. Claude containers do not need to restart.

## Risks / Trade-offs

- **Proxy adds latency to dependency downloads:** Squid is in the request path for every npm/maven fetch. Mitigation: Squid caches responses, so repeated fetches are faster. The latency for cache misses is minimal (local loopback).
- **Missing domain in allowlist breaks builds:** If a dependency is hosted on an unlisted domain, the download fails. Mitigation: the error is visible in dashboard logs (HTTP 403 from proxy), and fixing it is a one-line edit to `allowlist.txt` + proxy restart.
- **Read-only filesystem may break unexpected tools:** Some tools write to paths we haven't anticipated. Mitigation: errors are clear ("read-only filesystem"), and the fix is adding a tmpfs mount. The `read_only` flag is configurable and can be disabled.
- **Bare-metal mode has no proxy:** The Squid sidecar only works in the Docker Compose deployment. Mitigation: document this limitation. Bare-metal users who need network restriction can run their own proxy.

## Migration Plan

1. Add Squid container and allowlist file
2. Add security flags and resource limits to `docker-exec.sh`
3. Extend config parsing in `config.ts`
4. Update README documentation
5. No data migration needed, no breaking changes to existing config

**Rollback:** Remove the Squid service from `docker-compose.yml` and remove security flags from `docker-exec.sh`. All changes are additive.

## Open Questions

None, all decisions were made during exploration.
