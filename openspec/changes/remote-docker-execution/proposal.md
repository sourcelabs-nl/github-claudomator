## Why

The pipeline supports local Docker isolation but cannot offload Claude runs to a remote machine. Teams with dedicated build servers or constrained local resources need to run the inner Claude on a remote Docker host via SSH while keeping the dashboard and git operations local.

## What Changes

- **Add remote Docker execution to `docker-exec.sh`**: When `remote.host` is configured, rsync the worktree to the remote host, run `docker -H ssh://...` with the remote path bind-mounted, then rsync changes back after completion
- **Add remote credential handling to `resolve-credentials.sh`**: Write extracted OAuth/API credentials to the remote host as a temp file, mount into the remote container, clean up after
- **Extend config parsing**: Parse `isolation.docker.remote.host` and `isolation.docker.remote.worktree_path` from `config.yaml`
- **Pass remote config as env vars**: `DOCKER_REMOTE_HOST` and `DOCKER_REMOTE_WORKTREE_PATH` passed from `runner.ts` to scripts
- **Update `config.yaml.template`**: Add `remote` section under `docker`
- **PostToolUse hooks**: Document that hook logs are not available for remote runs (container can't reach `localhost:3000`); defer reverse SSH tunnel to a future change

## Capabilities

### New Capabilities
- `remote-docker`: Remote Docker execution via SSH with rsync-based worktree sync, credential forwarding, and streaming output

### Modified Capabilities
- `isolation-modes`: Add remote Docker as a sub-mode of `docker` isolation, extend config schema with `remote` section

## Impact

- **Scripts**: `scripts/docker-exec.sh` (remote execution path), `scripts/resolve-credentials.sh` (remote credential writing)
- **Dashboard**: `dashboard/src/lib/config.ts` (parse remote config), `dashboard/src/lib/runner.ts` (pass remote env vars)
- **Config**: `config.yaml.template` (remote section)
- **Prerequisites**: SSH access to remote host, Docker installed on remote host, rsync on both hosts
