## 1. Config and Types

- [ ] 1.1 Add `remote` section to `isolation.docker` in `config.yaml.template` with `host` and `worktree_path`
- [ ] 1.2 Extend `IsolationConfig` in `dashboard/src/lib/config.ts` to parse `docker.remote.host` and `docker.remote.worktree_path` (both optional, default empty)
- [ ] 1.3 Pass `DOCKER_REMOTE_HOST` and `DOCKER_REMOTE_WORKTREE_PATH` env vars from `isolationEnv()` in `dashboard/src/lib/runner.ts`

## 2. Remote Docker Execution

- [ ] 2.1 Add remote worktree sync function to `scripts/docker-exec.sh`: create remote dir, rsync local → remote before Docker
- [ ] 2.2 Add remote Docker invocation to `scripts/docker-exec.sh`: use `docker -H $DOCKER_REMOTE_HOST run` with remote worktree path as bind mount
- [ ] 2.3 Add rsync back function to `scripts/docker-exec.sh`: sync remote → local after Docker completes
- [ ] 2.4 Add remote cleanup to `scripts/docker-exec.sh`: delete remote credentials temp file on exit

## 3. Remote Credential Handling

- [ ] 3.1 Extend `scripts/resolve-credentials.sh` to support writing credentials to remote host via `ssh $HOST "cat > $TMPFILE"` when `DOCKER_REMOTE_HOST` is set
- [ ] 3.2 Set `DOCKER_CREDS_FILE` to the remote path so `docker-exec.sh` can mount it with `-v $REMOTE_CREDS:/home/claude/.claude/.credentials.json:ro`

## 4. Hook Handling

- [ ] 4.1 Update `ensure_worktree_hooks` in `scripts/common.sh` to skip hook provisioning when `DOCKER_REMOTE_HOST` is set (remote container can't reach localhost)

## 5. Health Check

- [ ] 5.1 Update `checkIsolationHealth()` in `dashboard/src/lib/config.ts` to use `docker -H ssh://host info` when remote is configured

## 6. Documentation

- [ ] 6.1 Add remote Docker setup instructions to `README.md`
- [ ] 6.2 Update `CLAUDE.md` isolation section to mention remote Docker
