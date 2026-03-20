## 1. Docker Compose: Socket Proxy Sidecar

- [x] 1.1 Add `socket-proxy` service to `docker-compose.yml` using pinned `tecnativa/docker-socket-proxy` image, mounting `/var/run/docker.sock:ro`, connected to `internal` network only
- [x] 1.2 Configure proxy environment variables: `CONTAINERS=1`, `IMAGES=1`, `NETWORKS=1`, `VOLUMES=1`, all others default to 0 (denied)
- [x] 1.3 Verify `socket-proxy` is NOT connected to `external` network and does not expose ports to the host

## 2. Configuration: Socket Proxy Settings

- [x] 2.1 Extend `config.ts` to parse `isolation.docker.socket_proxy.enabled` (default: `false`)
- [x] 2.2 Extend `runner.ts` `isolationEnv()` to propagate `DOCKER_SOCKET_PROXY` and `DOCKER_COMPOSE_NETWORK` environment variables when socket proxy is enabled
- [x] 2.3 Update `config.yaml.template` with the new `socket_proxy` section (commented out, documenting the option)

## 3. Script: docker-exec.sh Integration

- [x] 3.1 Read `DOCKER_SOCKET_PROXY` env var in `docker-exec.sh` and conditionally add `-e DOCKER_HOST=tcp://socket-proxy:2375` to container args
- [x] 3.2 When socket proxy is enabled, add `--network` to container args (from `DOCKER_COMPOSE_NETWORK` or `DOCKER_SOCKET_PROXY_NETWORK`)
- [x] 3.3 Verify that persistent container `docker exec` does not need additional flags (DOCKER_HOST is set at creation time)

## 4. Bare-Metal Socket Proxy Scripts

- [x] 4.1 Create `scripts/socket-proxy-start.sh`: create `automation-proxy` network if not exists, start `socket-proxy` container with same image/config as Compose, idempotent (skip if already running)
- [x] 4.2 Create `scripts/socket-proxy-stop.sh`: stop and remove `socket-proxy` container, remove `automation-proxy` network if empty, idempotent
- [x] 4.3 Update `runner.ts` `isolationEnv()` to set `DOCKER_SOCKET_PROXY_NETWORK=automation-proxy` when socket proxy is enabled and no Compose network is detected
- [x] 4.4 Update `docker-exec.sh` to use `DOCKER_SOCKET_PROXY_NETWORK` as fallback when `DOCKER_COMPOSE_NETWORK` is not set

## 5. Verification

- [ ] 5.1 Test with `docker compose up`: verify socket-proxy starts, Claude container can reach it via `DOCKER_HOST`
- [ ] 5.2 Test bare-metal: run `socket-proxy-start.sh`, verify Claude containers connect via `automation-proxy` network
- [ ] 5.3 Test Testcontainers: run a repo with Testcontainers integration tests, verify containers are created via the proxy
- [ ] 5.4 Test denied operations: verify exec, privileged container creation, and swarm endpoints are rejected
- [ ] 5.5 Test opt-out: verify that with `socket_proxy.enabled: false` (default), no `DOCKER_HOST` or `--network` is passed
