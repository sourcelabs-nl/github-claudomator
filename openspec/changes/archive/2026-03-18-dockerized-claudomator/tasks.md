## 1. Configurable data directory

- [x] 1.1 Add `data_dir` field to `config.yaml.template` (default: `"."`)
- [x] 1.2 Parse `data_dir` in `dashboard/src/lib/config.ts`, resolve to absolute path relative to project root
- [x] 1.3 Update `dashboard/src/lib/db.ts` to read db path from `data_dir` config, auto-create directory if needed
- [x] 1.4 Update `start.sh` to read `data_dir` from `config.yaml` and resolve `dashboard.log` path from it
- [x] 1.5 Add `data/` to `.gitignore`

## 2. Docker image

- [x] 2.1 Create `Dockerfile` that installs Node.js, git, jq, gh CLI, Claude Code CLI, copies project files, and installs dashboard dependencies
- [x] 2.2 Set `entrypoint.sh` as the image entrypoint

## 3. Entrypoint script

- [x] 3.1 Create `entrypoint.sh` that reads git identity from `config.yaml` (if set) or env vars, configures `git config --global`
- [x] 3.2 Configure gh auth from `GH_TOKEN` env var and run `gh auth setup-git`
- [x] 3.3 Write Claude OAuth credentials to `/root/.claude/.credentials.json` from `CLAUDE_CREDENTIALS` env var (if set)
- [x] 3.4 Start the dashboard in the foreground

## 4. Setup script

- [x] 4.1 Create `docker-setup.sh` that extracts `GH_TOKEN` via `gh auth token`, fails fast if not authenticated
- [x] 4.2 Extract Claude credentials: check `ANTHROPIC_API_KEY`, then Keychain, then `~/.claude/.credentials.json`; fail fast if none found
- [x] 4.3 Extract git identity from `git config user.name/email`, warn (don't fail) if not set
- [x] 4.4 Write all credentials to `.env.docker`

## 5. Docker Compose

- [x] 5.1 Create `docker-compose.yml` with volume mounts (`config.yaml:ro`, `data/:rw`, `work/:rw`), port mapping (3000), and env file (`.env.docker`)

## 6. Config and gitignore

- [x] 6.1 Add optional `git:` section to `config.yaml.template` with `user_name` and `user_email`
- [x] 6.2 Add `.env.docker` to `.gitignore`
- [x] 6.3 Parse optional `git` config in `dashboard/src/lib/config.ts`

## 7. Documentation

- [x] 7.1 Restructure README Setup section: "Option A: Docker (recommended)" with 3-step setup, "Option B: Bare metal" with existing instructions
