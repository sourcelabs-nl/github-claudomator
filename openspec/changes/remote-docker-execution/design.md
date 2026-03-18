## Context

The pipeline already supports `isolation.mode: "docker"` for local Docker execution. The Docker logic is cleanly separated: `docker-exec.sh` builds the `docker run` command, `resolve-credentials.sh` extracts OAuth/API credentials, and `claude-stream.sh` orchestrates. Remote Docker execution extends this by adding rsync-based worktree sync and SSH-based Docker invocation.

Key files: `scripts/docker-exec.sh`, `scripts/resolve-credentials.sh`, `dashboard/src/lib/config.ts` (`IsolationConfig`), `dashboard/src/lib/runner.ts` (`isolationEnv()`).

## Goals / Non-Goals

**Goals:**
- Run `claude -p` on a remote Docker host via `docker -H ssh://`
- Sync worktree to/from the remote host using rsync
- Forward OAuth or API key credentials to the remote container
- Streaming output works through SSH (Docker stdout/stderr passthrough)
- Clean up remote temp files (credentials, worktree) after each run

**Non-Goals:**
- Running git operations remotely (commit, push, PR creation stay local)
- PostToolUse hook support for remote runs (deferred — would need reverse SSH tunnel)
- Container orchestration or persistent remote environments
- Remote build cache management beyond volume mounts

## Decisions

### 1. rsync before/after, not continuous sync

Sync the worktree to the remote host before Claude starts, sync changes back after Claude finishes. No continuous sync during execution.

**Why:** Claude runs are self-contained — it reads files, makes changes, and exits. Continuous sync (fswatch, NFS) adds complexity and failure modes for no benefit. rsync is reliable, available everywhere, and handles deletions.

**Alternative considered:** sshfs/NFS mount — rejected due to latency on file-heavy operations and macOS FUSE dependency.

### 2. Extend `docker-exec.sh` with remote path, not a new file

Add remote logic to the existing `docker-exec.sh` since it's the Docker execution entry point. If `DOCKER_REMOTE_HOST` is set, the script:
1. Creates the remote worktree directory
2. rsyncs the local worktree to it
3. Writes credentials to a remote temp file
4. Runs `docker -H $DOCKER_REMOTE_HOST run` with remote paths
5. rsyncs changes back
6. Cleans up remote temp files

**Why:** Keeps the execution path in one place. `claude-stream.sh` doesn't need to know if Docker is local or remote — it just sources `docker-exec.sh`.

### 3. Credentials via temp file on remote host

For API key: pass as env var through Docker (`-e ANTHROPIC_API_KEY`). The key flows through SSH transparently.

For OAuth: `resolve-credentials.sh` extracts from Keychain/file locally, then the remote path in `docker-exec.sh` writes it to a temp file on the remote host via `ssh remote "cat > /tmp/file"`, mounts it into the container, and cleans up after.

**Why:** Docker `-e` works for simple strings but OAuth credentials are JSON blobs. A mounted file is cleaner and matches the local Docker approach.

### 4. Config under `isolation.docker.remote`

```yaml
isolation:
  mode: "docker"
  docker:
    image: "automation-claude:latest"
    cache_mounts:
      - "~/.m2:/home/claude/.m2"
    remote:
      host: "ssh://user@build-server"
      worktree_path: "/tmp/automation-worktrees"
```

When `remote` is absent or `host` is empty, Docker runs locally (existing behavior). No new `mode` value — remote is a Docker sub-feature, not a separate isolation mode.

### 5. Dashboard health check for remote Docker

Extend the existing Docker health check: when remote is configured, run `docker -H ssh://host info` instead of local `docker info`. Same healthy/unhealthy pattern.

## Risks / Trade-offs

- **rsync latency** → For large repos, initial sync can take seconds. Mitigation: `--delete` ensures subsequent syncs are incremental. Worktrees are typically small (single branch checkout).
- **SSH connection failures** → Script fails with clear error. Mitigation: health check warns in dashboard if SSH connection fails.
- **Remote disk space** → Worktrees accumulate in `worktree_path`. Mitigation: cleanup after each run. Document that users should monitor disk usage.
- **No hook logs** → PostToolUse hooks can't reach `localhost:3000` from a remote container. Accepted trade-off; stderr streaming still provides progress visibility. Reverse SSH tunnel is a future option.
- **Security** → Credentials are written to a temp file on the remote host (briefly). Mitigation: restrictive permissions (600), deleted in cleanup, SSH connection is encrypted.
