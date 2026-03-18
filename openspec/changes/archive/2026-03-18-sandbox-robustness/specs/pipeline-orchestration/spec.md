## MODIFIED Requirements

### Requirement: MANDATORY sandbox with --dangerously-skip-permissions
All `claude -p` invocations SHOULD have isolation enabled (sandbox, Docker, or equivalent). The `--dangerously-skip-permissions` flag bypasses tool-level permission prompts, while isolation provides OS-level filesystem and network restrictions. Isolation mode is configured via `config.yaml` under `isolation.mode`. When set to `none`, the pipeline SHALL still function but the dashboard SHALL display a warning.

#### Scenario: Sandbox mode enabled
- **WHEN** `isolation.mode` is `sandbox`
- **AND** headless Claude Code runs with `--dangerously-skip-permissions`
- **THEN** sandbox SHOULD be enabled in `~/.claude/settings.json`
- **AND** the dashboard SHALL warn if it is not

#### Scenario: Docker mode enabled
- **WHEN** `isolation.mode` is `docker`
- **THEN** Claude Code runs inside a Docker container which provides isolation
- **AND** no sandbox configuration is needed in `settings.json`

#### Scenario: No isolation mode
- **WHEN** `isolation.mode` is `none`
- **THEN** Claude Code runs directly on the host without isolation
- **AND** the dashboard SHALL display a persistent warning

### Requirement: Central sandbox prohibition via claude-stream.sh
The `claude-stream.sh` wrapper SHALL prepend a sandbox bypass prohibition instruction to every prompt ONLY when running in `sandbox` isolation mode. In `docker` or `none` mode, the prohibition hint SHALL be omitted.

#### Scenario: Sandbox hint prepended in sandbox mode
- **WHEN** any pipeline script calls `claude-stream.sh` with `isolation.mode` set to `sandbox`
- **THEN** the prompt is prefixed with an instruction telling Claude to never disable or bypass the sandbox

#### Scenario: Sandbox hint omitted in docker mode
- **WHEN** any pipeline script calls `claude-stream.sh` with `isolation.mode` set to `docker`
- **THEN** no sandbox prohibition is prepended to the prompt

#### Scenario: Sandbox hint omitted in none mode
- **WHEN** any pipeline script calls `claude-stream.sh` with `isolation.mode` set to `none`
- **THEN** no sandbox prohibition is prepended to the prompt

### Requirement: PATH resolution for sandboxed environments
The `claude-stream.sh` wrapper SHALL detect the host paths for `node`, `mvn`, and `java` and prepend an `export PATH` instruction to the prompt ONLY when running in `sandbox` isolation mode. In `docker` mode, tools are available on PATH inside the container. In `none` mode, tools are available on the host PATH natively.

#### Scenario: PATH hint in sandbox mode
- **WHEN** `isolation.mode` is `sandbox` and `node` is available on the host PATH
- **THEN** its directory is included in the PATH export instruction in the prompt

#### Scenario: PATH hint omitted in docker mode
- **WHEN** `isolation.mode` is `docker`
- **THEN** no PATH export instruction is prepended to the prompt

#### Scenario: PATH hint omitted in none mode
- **WHEN** `isolation.mode` is `none`
- **THEN** no PATH export instruction is prepended to the prompt

## REMOVED Requirements

### Requirement: Worktree sandbox network propagation
**Reason**: Sandbox configuration should come from the user's global `~/.claude/settings.json`, not be propagated from the automation project's settings into each worktree. Project-level `settings.json` only affects interactive CLI sessions, not headless `claude -p` runs. The `ensure_worktree_sandbox_network()` function in `common.sh` and all its call sites in pipeline scripts SHALL be removed.
**Migration**: Configure sandbox settings in `~/.claude/settings.json` (global) instead of relying on worktree propagation. See README for setup instructions.
