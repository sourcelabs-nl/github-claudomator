## Context

`start.sh` and `stop.sh` manage the dashboard lifecycle (starting Next.js dev server, killing it on stop). Both scripts hardcode port 3000 in four places:

1. `start.sh:21` — `npx next dev` without `--port`
2. `start.sh:23` — startup message says `http://localhost:3000`
3. `stop.sh:21` — fallback kill uses `lsof -ti :3000`
4. `stop.sh:24` — echo says "port 3000"

Meanwhile, `config.yaml` already declares `dashboard.port: 3000`, and `scripts/common.sh` demonstrates the project's config-parsing convention using `grep`/`awk`.

## Goals / Non-Goals

**Goals:**
- Both scripts read `dashboard.port` from `config.yaml` and use it everywhere port 3000 is currently hardcoded
- Default to 3000 when the config file is missing or the value is empty
- Follow the existing `grep`/`awk` parsing pattern from `scripts/common.sh`

**Non-Goals:**
- Validating the port value (numeric, range) — consistent with existing patterns
- Updating other hardcoded port references (`.claude/settings.json` hooks URL, `CLAUDE.md` docs)
- Extracting a shared config-parsing function into `common.sh` — these scripts don't source `common.sh` today and adding that dependency is out of scope

## Decisions

**Inline port parsing over sourcing `common.sh`**: `start.sh` and `stop.sh` are standalone scripts that don't source `common.sh`. Adding that dependency would change their contract. Instead, we duplicate the small `grep`/`awk` pattern inline. The duplication is minimal (4 lines) and matches the existing convention.

**`grep 'port:'` with `head -1`**: This matches the first `port:` key in the file. Since `dashboard.port` is currently the only `port:` key in `config.yaml`, this is sufficient. A more specific pattern like `grep 'dashboard' -A1 | grep 'port:'` would be over-engineered given the current config structure.

**Default to 3000**: If `config.yaml` is missing or doesn't contain a `port:` line, the variable falls back to 3000, preserving backward compatibility.

## Risks / Trade-offs

**`grep 'port:'` matches the first occurrence** → If another `port:` key is added above `dashboard.port` in config, it would be picked up instead. Mitigation: this is a known limitation of the grep/awk pattern already used in `common.sh` for `repo:`. The config file is small and controlled.

**Duplicated parsing logic in two scripts** → If the parsing pattern needs to change, both files must be updated. Mitigation: the pattern is trivial (4 lines) and unlikely to change. Extracting to `common.sh` is a future option if more scripts need config values.
