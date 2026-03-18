## ADDED Requirements

### Requirement: Remote worktree sync via rsync
When remote Docker is configured, `docker-exec.sh` SHALL rsync the local worktree to the remote host before Claude execution and rsync changes back after completion. The remote worktree path SHALL be `<worktree_path>/<worktree_basename>` on the remote host.

#### Scenario: Worktree synced to remote before execution
- **WHEN** `DOCKER_REMOTE_HOST` is set
- **THEN** the script runs `rsync -az --delete "$PWD/" "$REMOTE_HOST:$REMOTE_WORKTREE/"` before starting Docker

#### Scenario: Changes synced back after execution
- **WHEN** Docker execution completes on the remote host
- **THEN** the script runs `rsync -az --delete "$REMOTE_HOST:$REMOTE_WORKTREE/" "$PWD/"` to pull changes back

#### Scenario: Remote directory created if missing
- **WHEN** the remote worktree path does not exist
- **THEN** the script creates it via `ssh $HOST "mkdir -p $PATH"` before rsync

### Requirement: Remote Docker invocation via SSH
When remote Docker is configured, `docker-exec.sh` SHALL use `docker -H $DOCKER_REMOTE_HOST run` instead of `docker run`. The bind mount SHALL reference the remote worktree path, not the local path.

#### Scenario: Docker runs on remote host
- **WHEN** `DOCKER_REMOTE_HOST` is `ssh://user@build-server`
- **THEN** the command is `docker -H ssh://user@build-server run --rm -w /workspace -v /tmp/automation-worktrees/<name>:/workspace ...`

#### Scenario: Streaming output through SSH
- **WHEN** Docker runs on a remote host
- **THEN** stdout and stderr pass through SSH to the local FIFO, and the streaming logic in `claude-stream.sh` works unchanged

### Requirement: Remote credential forwarding
When remote Docker is configured, credentials SHALL be written to a temp file on the remote host and mounted into the container. The temp file SHALL be cleaned up after execution.

#### Scenario: OAuth credentials forwarded to remote
- **WHEN** `DOCKER_REMOTE_HOST` is set and OAuth credentials are extracted locally
- **THEN** the credentials are written to a temp file on the remote host via `ssh $HOST "cat > $TMPFILE"` and mounted read-only into the container

#### Scenario: API key forwarded to remote
- **WHEN** `DOCKER_REMOTE_HOST` is set and `ANTHROPIC_API_KEY` is available
- **THEN** the API key is passed via `-e ANTHROPIC_API_KEY` (works transparently through SSH)

#### Scenario: Remote credentials cleaned up
- **WHEN** Docker execution finishes (success or failure)
- **THEN** the remote temp credentials file is deleted via `ssh $HOST "rm -f $TMPFILE"`

### Requirement: Remote cleanup on completion
After Docker execution completes, the script SHALL clean up remote temp files (credentials). The remote worktree directory SHALL be preserved for potential re-runs (same ticket, retry).

#### Scenario: Credentials cleaned, worktree preserved
- **WHEN** Docker execution finishes
- **THEN** the remote credentials temp file is deleted
- **AND** the remote worktree directory is preserved

### Requirement: No PostToolUse hooks for remote runs
When running on a remote Docker host, PostToolUse HTTP hooks SHALL NOT be configured in the worktree's `.claude/settings.json`. The remote container cannot reach `localhost:3000` on the dashboard host.

#### Scenario: Hooks skipped for remote Docker
- **WHEN** `DOCKER_REMOTE_HOST` is set
- **THEN** `ensure_worktree_hooks` SHALL skip hook provisioning or use a no-op URL
