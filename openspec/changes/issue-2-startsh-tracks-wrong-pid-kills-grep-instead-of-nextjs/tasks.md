## 1. Fix PID tracking in start.sh

- [ ] 1.1 Replace `npx next dev 2>&1 | grep --line-buffered -v -E '^ *(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS) /' >> "$LOG_FILE" &` with `npx next dev >> "$LOG_FILE" 2>&1 &` on line 21
- [ ] 1.2 Update the misleading comment on line 20 from "Use exec in subshell so the PID file tracks the actual next process" to accurately describe the direct background launch approach

## 2. Verification

- [ ] 2.1 Run `./start.sh` and verify the PID in `.dashboard.pid` matches the actual `npx next dev` process (not a grep process)
- [ ] 2.2 Run `./stop.sh` and verify the Next.js process is terminated — no orphan process remains on port 3000
