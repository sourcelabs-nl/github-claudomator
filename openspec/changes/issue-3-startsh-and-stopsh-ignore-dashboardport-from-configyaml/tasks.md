## 1. Update start.sh

- [ ] 1.1 Add port-parsing block after `LOG_FILE` declaration (line 6) that reads `dashboard.port` from `config.yaml` using `grep`/`awk`, defaulting to 3000
- [ ] 1.2 Update `npx next dev` command to pass `--port "$PORT"`
- [ ] 1.3 Update startup echo message to use `$PORT` instead of hardcoded 3000

## 2. Update stop.sh

- [ ] 2.1 Add port-parsing block after `PID_FILE` declaration (line 5) that reads `dashboard.port` from `config.yaml` using `grep`/`awk`, defaulting to 3000
- [ ] 2.2 Update fallback `lsof` command to use `$PORT` instead of hardcoded 3000
- [ ] 2.3 Update fallback echo message to use `$PORT` instead of hardcoded 3000
