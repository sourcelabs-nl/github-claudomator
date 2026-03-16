## 1. Add dependency check to start.sh

- [ ] 1.1 Add conditional npm install block to `start.sh` between the `cd "$SCRIPT_DIR/dashboard"` line (line 12) and the `npx next dev` line (line 15). The block checks if `node_modules/` is missing or if `package.json` is newer than `node_modules/.package-lock.json`, and runs `npm install --no-audit --no-fund` if either condition is true.

## 2. Verify the fix

- [ ] 2.1 Test that `start.sh` triggers `npm install` when `node_modules/` is absent (fresh checkout scenario)
- [ ] 2.2 Test that `start.sh` skips `npm install` when dependencies are already up to date
