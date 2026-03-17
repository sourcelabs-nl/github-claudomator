## 1. Rebase error handling and validation helper

- [x] 1.1 Update `sync_with_main` in `scripts/common.sh` to catch rebase failures, abort, and return non-zero
- [x] 1.2 Add `validate_branch_commits` helper to `scripts/common.sh` that warns about commits not referencing the expected issue

## 2. Cherry-pick based branch recreation

- [x] 2.1 Update `scripts/plan-ticket.sh` branch creation to cherry-pick only relevant commits when reusing a remote branch
- [x] 2.2 Update `scripts/implement-ticket.sh` branch recreation to cherry-pick only relevant commits when reusing a remote branch

## 3. Error handling and validation integration

- [x] 3.1 Replace `git pull --rebase || true` in `scripts/implement-ticket.sh` with proper error logging and rebase abort
- [x] 3.2 Call `validate_branch_commits` in `plan-ticket.sh` after sync, before push
- [x] 3.3 Call `validate_branch_commits` in `implement-ticket.sh` before the final push
