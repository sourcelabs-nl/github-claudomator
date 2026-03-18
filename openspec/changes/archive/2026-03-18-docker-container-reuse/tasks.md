## 1. Container helpers in common.sh

- [x] 1.1 Add `docker_container_name()` function that returns `automation-<CHANGE_NAME>`
- [x] 1.2 Add `remove_docker_container()` function that runs `docker rm -f` on the ticket's container

## 2. Core create-or-exec logic

- [x] 2.1 Rewrite `scripts/docker-exec.sh` to check for `DOCKER_CONTAINER_NAME` env var — if unset, use current `docker run --rm` behavior
- [x] 2.2 When `DOCKER_CONTAINER_NAME` is set: check if container is running, exec into it; if stopped, remove and recreate; if missing, create with `sleep infinity` then exec
- [x] 2.3 Update `scripts/resolve-credentials.sh` to use stable file path (`$WORKTREE_DIR/.docker-creds.json`) when `DOCKER_CONTAINER_NAME` is set, and re-extract credentials before each exec

## 3. Script opt-in

- [x] 3.1 In `scripts/plan-ticket.sh`, export `DOCKER_CONTAINER_NAME` after `derive_names`
- [x] 3.2 In `scripts/implement-ticket.sh`, export `DOCKER_CONTAINER_NAME` after `derive_names`
- [x] 3.3 In `scripts/instruct-ticket.sh`, export `DOCKER_CONTAINER_NAME` after `derive_names`
- [x] 3.4 In `scripts/feedback-ticket.sh`, export `DOCKER_CONTAINER_NAME` after `derive_names`

## 4. Cleanup trap adjustment

- [x] 4.1 In `scripts/claude-stream.sh`, skip `DOCKER_CREDS_FILE` cleanup when using stable creds path (persistent container mode)

## 5. Container cleanup on lifecycle events

- [x] 5.1 In `scripts/restart-ticket.sh`, add `remove_docker_container` call after worktree removal
- [x] 5.2 Add `.docker-creds.json` to `.gitignore`

## 6. Orphaned container recovery

- [x] 6.1 Add `cleanupOrphanedContainers()` function in `dashboard/src/lib/recovery.ts` that finds `automation-*` containers and removes those not matching active tickets
- [x] 6.2 Call `cleanupOrphanedContainers()` from the dashboard startup path

## 7. Documentation

- [x] 7.1 Update `README.md` Docker section to mention container reuse between pipeline steps
