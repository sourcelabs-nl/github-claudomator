# flow-detection Specification

## Purpose
TBD - created by archiving change flow-detection-and-provisioning. Update Purpose after archive.
## Requirements
### Requirement: Auto-detect OpenSpec availability during scan
The scan route SHALL check whether the target repository contains an `openspec/` directory in its root after cloning or fetching. The result SHALL be stored as `openspec_available` on each ticket created or updated from that repo.

#### Scenario: Target repo has openspec/ directory
- **WHEN** the scan route clones or fetches a target repo
- **AND** the repo contains an `openspec/` directory at its root
- **THEN** all tickets created or updated from that repo SHALL have `openspec_available` set to `true`

#### Scenario: Target repo does not have openspec/ directory
- **WHEN** the scan route clones or fetches a target repo
- **AND** the repo does not contain an `openspec/` directory at its root
- **THEN** all tickets created or updated from that repo SHALL have `openspec_available` set to `false`

#### Scenario: Detection runs on every scan
- **WHEN** a repo is scanned multiple times
- **THEN** the `openspec_available` value is re-evaluated each time based on the current state of the repo
- **AND** newly created tickets reflect the latest detection result

### Requirement: Provision OpenSpec skills into worktrees
The pipeline scripts SHALL copy `.claude/skills/openspec-*/` from the automation repo into the worktree's `.claude/skills/` directory before running any OpenSpec skill invocation. This is required because `.claude/` files are typically gitignored in target repos.

#### Scenario: Skills provisioned before planning
- **WHEN** `plan-ticket.sh` is about to invoke Claude with an OpenSpec skill
- **THEN** it first copies all `.claude/skills/openspec-*/` directories from the automation project root into the worktree's `.claude/skills/`

#### Scenario: Skills provisioned before implementation (OpenSpec flow)
- **WHEN** `implement-ticket.sh` runs in OpenSpec mode (DIRECT_IMPL=false)
- **THEN** it first copies all `.claude/skills/openspec-*/` directories from the automation project root into the worktree's `.claude/skills/`

#### Scenario: Skills not provisioned for direct implementation
- **WHEN** `implement-ticket.sh` runs in direct mode (DIRECT_IMPL=true)
- **THEN** no OpenSpec skills are copied into the worktree

#### Scenario: Existing skills are overwritten
- **WHEN** the worktree already has `.claude/skills/openspec-*/` from a previous run
- **THEN** the skills are overwritten with the latest versions from the automation repo

### Requirement: Pipeline scripts use skill invocations instead of commands
The pipeline scripts SHALL invoke OpenSpec operations using skill names instead of `/opsx:*` command names.

#### Scenario: Planning invokes openspec-ff-change skill
- **WHEN** `plan-ticket.sh` runs the OpenSpec planning flow
- **THEN** it invokes `/openspec-ff-change` instead of `/opsx:ff`

#### Scenario: Implementation invokes openspec-apply-change skill
- **WHEN** `implement-ticket.sh` runs the OpenSpec implementation flow
- **THEN** it invokes `/openspec-apply-change` instead of `/opsx:apply`

#### Scenario: Verification invokes openspec-verify-change skill
- **WHEN** `implement-ticket.sh` runs verification
- **THEN** it invokes `/openspec-verify-change` instead of `/opsx:verify`

#### Scenario: Archive invokes openspec-archive-change skill
- **WHEN** `implement-ticket.sh` runs archival
- **THEN** it invokes `/openspec-archive-change` instead of `/opsx:archive`

