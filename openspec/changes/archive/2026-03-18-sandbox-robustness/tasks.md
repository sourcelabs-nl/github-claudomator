## 1. Config and Types

- [x] 1.1 Add `isolation` section to `config.yaml.template` with `mode`, `docker.image`, and `docker.cache_mounts`
- [x] 1.2 Update `AppConfig` interface and `getConfig()` in `dashboard/src/lib/config.ts` to parse the `isolation` section with defaults (`mode: "sandbox"`, `image: "automation-claude:latest"`)
- [x] 1.3 Write isolation config to a temp file or env var so `claude-stream.sh` can read it (e.g. `ISOLATION_MODE` env var passed through `runner.ts`)

## 2. Remove Worktree Sandbox Propagation

- [x] 2.1 Remove `ensure_worktree_sandbox_network()` function from `scripts/common.sh`
- [x] 2.2 Remove `ensure_worktree_sandbox_network` call from `scripts/implement-ticket.sh`
- [x] 2.3 Remove `ensure_worktree_sandbox_network` call from `scripts/plan-ticket.sh`
- [x] 2.4 Remove `ensure_worktree_sandbox_network` call from `scripts/feedback-ticket.sh`
- [x] 2.5 Remove `ensure_worktree_sandbox_network` call from `scripts/instruct-ticket.sh`

## 3. Refactor claude-stream.sh

- [x] 3.1 Read `ISOLATION_MODE` env var (default: `sandbox`) at the top of `claude-stream.sh`
- [x] 3.2 Make sandbox check conditional: only run when `ISOLATION_MODE=sandbox`, downgrade from hard exit to a logged warning
- [x] 3.3 Make PATH resolution conditional: only run when `ISOLATION_MODE=sandbox`
- [x] 3.4 Make sandbox prohibition hint conditional: only prepend when `ISOLATION_MODE=sandbox`
- [x] 3.5 Add Docker execution path: when `ISOLATION_MODE=docker`, wrap the `claude -p` command in `docker run` with bind-mount, cache mounts (`DOCKER_CACHE_MOUNTS`), `ANTHROPIC_API_KEY`, and the configured image (`DOCKER_IMAGE`)
- [x] 3.6 Ensure FIFO-based streaming and cleanup work for both direct and Docker execution paths

## 4. Runner Integration

- [x] 4.1 Update `runScript()` in `dashboard/src/lib/runner.ts` to pass `ISOLATION_MODE`, `DOCKER_IMAGE`, and `DOCKER_CACHE_MOUNTS` env vars from the parsed config to spawned scripts

## 5. Dashboard Isolation Warning

- [x] 5.1 Add isolation health check function in `dashboard/src/lib/` that checks sandbox enabled in `~/.claude/settings.json` (for sandbox mode) or Docker availability (for docker mode)
- [x] 5.2 Extend `/api/config` endpoint to return isolation health status alongside existing GitHub health
- [x] 5.3 Add `isolationHealth` state and dismissible amber warning banner in `page.tsx` (follow existing `githubHealth` pattern)

## 6. Docker Image

- [x] 6.1 Create `Dockerfile.claude` in project root with Node.js, Claude Code CLI, git, Java 17, and Maven
- [x] 6.2 Add build instructions to README.md

## 7. Documentation

- [x] 7.1 Update `CLAUDE.md` mandatory sandbox section to reflect isolation modes
- [x] 7.2 Update `openspec/specs/pipeline-orchestration/spec.md` with the modified requirements from the delta spec
