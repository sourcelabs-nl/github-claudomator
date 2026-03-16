## 1. Fix start.sh process launch

- [ ] 1.1 Replace the `npx next dev ... | grep ...` pipeline on line 23 with `npx next dev --port "$PORT" >> "$LOG_FILE" 2>&1 &` so that `$!` captures the Next.js process PID
- [ ] 1.2 Update the comment on line 22 from "Use exec in subshell so the PID file tracks the actual next process" to accurately describe the direct redirect approach

## 2. Verification

- [ ] 2.1 Run `start.sh` and verify the PID in `.dashboard.pid` corresponds to the `npx next dev` process (not `grep`)
- [ ] 2.2 Run `stop.sh` and verify no orphan Next.js/node processes remain on the dashboard port
