# Automation Pipeline

## MANDATORY: Headless Claude Code Invocation

All `claude -p` invocations in pipeline scripts MUST use `--dangerously-skip-permissions`. This is required for headless mode to work without interactive permission prompts.

```bash
claude -p "<prompt>" --dangerously-skip-permissions
```

This applies to ALL scripts:
- `scripts/assess-ticket.sh`
- `scripts/plan-ticket.sh`
- `scripts/implement-ticket.sh`

Never invoke `claude -p` without `--dangerously-skip-permissions` — it will hang waiting for user input.

## MANDATORY: Sandboxing

`--dangerously-skip-permissions` MUST only be used with sandboxing enabled. Sandboxing is NOT a CLI flag — it is configured via `settings.json` or the `/sandbox` command inside Claude Code. It provides OS-level filesystem and network isolation (Seatbelt on macOS, bubblewrap on Linux).

Ensure sandboxing is enabled in the environment where headless scripts run:

```json
{
  "sandbox": {
    "enabled": true
  }
}
```

Without sandboxing, `--dangerously-skip-permissions` gives Claude unrestricted access to the filesystem and network, which is unsafe.
