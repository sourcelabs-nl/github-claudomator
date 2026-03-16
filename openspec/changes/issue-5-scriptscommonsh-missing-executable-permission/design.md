## Context

The `scripts/` directory contains shell scripts for the automation pipeline. All scripts have executable permissions (755) except `common.sh` which has 644. `common.sh` is sourced by other scripts (`assess-ticket.sh`, `plan-ticket.sh`, `implement-ticket.sh`, `restart-ticket.sh`) and provides shared utility functions. Git tracks file permissions via the executable bit.

## Goals / Non-Goals

**Goals:**
- Make `scripts/common.sh` permissions consistent with all other scripts in the directory (755).

**Non-Goals:**
- Changing any script content or behavior.
- Modifying how `common.sh` is consumed (it will continue to be sourced, not executed directly).

## Decisions

**Use `chmod +x` to set executable permission**: This is the standard Unix approach. Git will track the filemode change, making it persistent across clones. No alternative is needed — this is the canonical solution.

## Risks / Trade-offs

No risks. The change is purely cosmetic — `common.sh` is sourced (not executed directly), so the executable bit has no functional effect. The only trade-off is a minor git diff for a non-functional change, which is acceptable for consistency.
