## Why

All scripts in `scripts/` have executable permissions (755) except `common.sh` which is 644. While `common.sh` works because it is `source`d by other scripts, the inconsistency could cause confusion and violates the convention that all files in the scripts directory are executable.

## What Changes

- Add executable permission (`chmod +x`) to `scripts/common.sh` so it matches the 755 permissions of all other scripts in the directory.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None — this is a file permission fix only, no spec-level behavior changes.

## Impact

- `scripts/common.sh`: File permission changes from 644 to 755. Git tracks the executable bit, so this will show as a filemode change in the commit.
- No functional impact — `common.sh` is sourced (not executed directly) by `assess-ticket.sh`, `plan-ticket.sh`, `implement-ticket.sh`, and `restart-ticket.sh`.
