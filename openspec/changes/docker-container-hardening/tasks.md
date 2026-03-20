## 1. Squid Proxy Setup

- [x] 1.1 Create `docker/squid.conf` with allowlist-based ACL configuration permitting only CONNECT on ports 443/8443 and HTTP to allowed domains
- [x] 1.2 Create `docker/allowlist.txt` with the default domain allowlist (npmjs, maven, spring, github, anthropic, claude docs)
- [x] 1.3 Add `squid` service to `docker-compose.yml` with the Squid config and allowlist mounted, and configure the `automation` service to depend on it

## 2. Container Security Flags

- [x] 2.1 Update `docker-exec.sh` persistent container path to add `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--read-only`, and tmpfs mounts for `/tmp` and `/home/claude`
- [x] 2.2 Update `docker-exec.sh` ephemeral container path to add the same security flags and tmpfs mounts
- [x] 2.3 Update `docker-exec.sh` both paths to add resource limit flags (`--memory`, `--cpus`, `--pids-limit`)
- [x] 2.4 Update `docker-exec.sh` both paths to add `HTTP_PROXY` and `HTTPS_PROXY` env vars when `DOCKER_PROXY_URL` is set

## 3. Configuration

- [x] 3.1 Extend `IsolationConfig` interface in `dashboard/src/lib/config.ts` with `security` (cap_drop_all, no_new_privileges, read_only) and `resources` (memory, cpus, pids_limit) fields, with defaults
- [x] 3.2 Update `getConfig()` in `config.ts` to parse the new `isolation.docker.security` and `isolation.docker.resources` sections from config.yaml
- [x] 3.3 Update `isolationEnv()` in `dashboard/src/lib/runner.ts` to pass the new security and resource settings as environment variables to pipeline scripts
- [x] 3.4 Update `docker-exec.sh` to read the new environment variables and apply them as Docker flags
- [x] 3.5 Update `config.yaml.template` with the new security and resources sections (commented out, showing defaults)

## 4. Docker Compose Network Integration

- [x] 4.1 Configure `docker-compose.yml` so the `squid` service is on an internal network and also has external access, while the `automation` service routes through squid
- [x] 4.2 Set `HTTP_PROXY` and `HTTPS_PROXY` environment variables on the `automation` service in `docker-compose.yml` pointing to `http://squid:3128`
- [x] 4.3 Update `docker/entrypoint.sh` to export `DOCKER_PROXY_URL` when `HTTP_PROXY` is set, so pipeline scripts know a proxy is available for Claude containers

## 5. Documentation

- [x] 5.1 Update README.md "Isolation modes" section to document the new container hardening controls (security flags, resource limits)
- [x] 5.2 Update README.md to document the network proxy, allowlist file, and how to add domains
- [x] 5.3 Update README.md "Configuration reference" section with the new `isolation.docker.security` and `isolation.docker.resources` fields
