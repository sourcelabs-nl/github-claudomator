## Why

Setting up Claudomator requires installing Node.js, gh CLI, jq, Claude Code CLI, and configuring sandbox/isolation manually. A containerized deployment reduces setup to a single script + `docker compose up`, while the container boundary itself provides isolation — no Seatbelt or bubblewrap configuration needed.

## What Changes

- Add a `Dockerfile` that packages the full Claudomator runtime (dashboard, scripts, Claude CLI, gh CLI, jq, Node.js, git)
- Add a `docker-compose.yml` that mounts `config.yaml`, `data/`, and `work/` from the host
- Add configurable `data_dir` in `config.yaml` (default: `.` for backward compatibility) — controls where `automation.db` and `dashboard.log` are written. Docker sets this to `data`
- Add a `docker-setup.sh` script that extracts credentials from the host (gh token, Claude auth, git identity), validates them, and writes `.env.docker` for compose
- Add a container `entrypoint.sh` that configures git identity and gh auth, then starts the dashboard
- `isolation: none` is the default (and only practical option) when running inside the container — the container boundary IS the isolation
- Git identity (`user.name`, `user.email`) extracted from host by default, overridable via `config.yaml`

### What lives where

| Location | Contents |
|----------|----------|
| Inside container (ephemeral) | Dashboard, scripts, CLIs, Node.js, openspec/ |
| Host via volume (persistent) | `data/` (automation.db, dashboard.log), `config.yaml`, `work/` (clones + worktrees) |
| Host via env (credentials) | `GH_TOKEN`, Claude auth, git identity |

## Capabilities

### New Capabilities

- `dockerized-deployment`: Containerized Claudomator deployment with setup script, compose file, and entrypoint

### Modified Capabilities

_(none — this is an additive deployment option, existing bare-metal setup is unchanged)_

## Impact

- New files: `Dockerfile`, `docker-compose.yml`, `docker-setup.sh`, `entrypoint.sh`
- `config.yaml.template` gains optional `git:` section and `data_dir` field
- `dashboard/src/lib/db.ts` and `start.sh` resolve db/log paths from `data_dir` config
- `.dashboard.pid` stays at project root (ephemeral, not configurable)
- `README.md` restructured: Setup section split into "Option A: Docker (recommended)" and "Option B: Bare metal", with Docker first as the simpler path
- Existing `Dockerfile.claude` (for `isolation.mode: docker`) is unaffected — different purpose
