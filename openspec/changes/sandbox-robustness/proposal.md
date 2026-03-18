## Why

The pipeline's sandbox setup is unreliable: the script check in `claude-stream.sh` only reads config files but cannot verify actual OS enforcement, the PATH hack for sandboxed environments is fragile and wastes tokens, and the `ensure_worktree_sandbox_network()` config propagation adds complexity without guarantees. Project-level sandbox settings only affect the interactive CLI session — not headless `claude -p` runs in worktrees — which was not understood until now. Users have no visibility into whether isolation is active, creating a false sense of security.

## What Changes

- **Remove worktree sandbox propagation**: Delete `ensure_worktree_sandbox_network()` from `common.sh` and all calls from pipeline scripts. Sandbox config should come from the user's global `~/.claude/settings.json`, not be copied into worktrees.
- **Make sandbox hints conditional**: In `claude-stream.sh`, only inject the sandbox prohibition hint and PATH resolution when sandbox is actually detected as enabled. When disabled, skip them entirely to avoid prompt bloat.
- **Add Docker execution mode**: Add a `docker` section to `config.yaml` so `claude-stream.sh` can run the inner `claude -p` inside a Docker container instead of on the host. Docker provides true filesystem/network isolation without Seatbelt, PATH hacks, or config propagation.
- **Add isolation health check to dashboard**: Extend the `/api/config` endpoint to check whether sandbox or Docker isolation is configured. Show a persistent warning banner (same pattern as the existing GitHub health banner) when neither is enabled.
- **Update config.yaml.template**: Add an `isolation` section with `mode` (`sandbox`, `docker`, or `none`) and Docker-specific settings.

## Capabilities

### New Capabilities
- `isolation-modes`: Configurable isolation strategy (sandbox, Docker, or none) with runtime detection and dashboard health warnings

### Modified Capabilities
- `pipeline-orchestration`: Remove mandatory sandbox requirement, make it one of several isolation options. Remove worktree sandbox propagation. Make PATH hints and sandbox prohibition conditional.

## Impact

- **Scripts**: `claude-stream.sh` (sandbox check, PATH hack, hints become conditional + Docker exec path), `common.sh` (remove `ensure_worktree_sandbox_network`), `implement-ticket.sh`, `plan-ticket.sh`, `feedback-ticket.sh`, `instruct-ticket.sh` (remove `ensure_worktree_sandbox_network` calls)
- **Dashboard**: `/api/config/route.ts` (add isolation health check), `page.tsx` (add isolation warning banner), `lib/config.ts` (parse new `isolation` config section)
- **Config**: `config.yaml.template` (new `isolation` section)
- **Docs**: `CLAUDE.md` (update mandatory sandbox section), `README.md` (already updated in this conversation)
- **Docker**: New `Dockerfile.claude` for building the Claude execution image
