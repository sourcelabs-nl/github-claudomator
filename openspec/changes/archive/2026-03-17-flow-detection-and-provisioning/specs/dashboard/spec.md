## MODIFIED Requirements

### Requirement: Manual approval before planning
The dashboard SHALL require explicit user action to start planning. A "Plan" button SHALL be shown on tickets in the `assessed` state based on flow availability. Planning does not begin until the user clicks "Plan".

#### Scenario: Plan button shown for OpenSpec-available repo (any complexity)
- **WHEN** a ticket is in `assessed` state
- **AND** the ticket has `openspec_available = true`
- **THEN** a "Plan" button is shown alongside the "Implement" button

#### Scenario: Plan button shown with opt-in for complex ticket in non-OpenSpec repo
- **WHEN** a ticket is in `assessed` state
- **AND** the ticket has `openspec_available = false`
- **AND** the ticket has `complexity = "complex"`
- **THEN** a "Plan" button is shown alongside the "Implement" button
- **AND** clicking "Plan" shows a confirm dialog: "This repo doesn't have OpenSpec. Provision it into the worktree for planning? The commands won't be committed to the repo."
- **AND** the user must confirm before planning begins

#### Scenario: Plan button hidden for simple ticket in non-OpenSpec repo
- **WHEN** a ticket is in `assessed` state
- **AND** the ticket has `openspec_available = false`
- **AND** the ticket has `complexity = "simple"`
- **THEN** only the "Implement" button is shown (no "Plan" button)

#### Scenario: Recommended action emphasis for OpenSpec-available complex ticket
- **WHEN** a ticket has `openspec_available = true` and `complexity = "complex"`
- **THEN** the "Plan" button is visually emphasized as the recommended action

#### Scenario: Recommended action emphasis for simple ticket
- **WHEN** a ticket has `complexity = "simple"` (regardless of OpenSpec availability)
- **THEN** the "Implement" button is visually emphasized as the recommended action

#### Scenario: Recommended action emphasis for non-OpenSpec complex ticket
- **WHEN** a ticket has `openspec_available = false` and `complexity = "complex"`
- **THEN** the "Implement" button is visually emphasized as the recommended action

## ADDED Requirements

### Requirement: Display flow indicator
The dashboard SHALL display a flow indicator on assessed tickets showing which pipeline flow is active or recommended, replacing the current complexity-only badge. The indicator shows "Direct" or "OpenSpec" as the primary label with complexity as secondary context.

#### Scenario: Direct flow indicator for simple ticket
- **WHEN** a ticket has `complexity = "simple"` and `openspec_available = false`
- **THEN** the flow indicator shows "Direct" with "Simple" as secondary context

#### Scenario: Direct flow indicator with OpenSpec available
- **WHEN** a ticket has `complexity = "simple"` and `openspec_available = true`
- **THEN** the flow indicator shows "Direct" as recommended with "Simple" as secondary context

#### Scenario: OpenSpec flow indicator for complex ticket
- **WHEN** a ticket has `complexity = "complex"` and `openspec_available = true`
- **THEN** the flow indicator shows "OpenSpec" as recommended with "Complex" as secondary context

#### Scenario: Direct flow indicator for complex non-OpenSpec ticket
- **WHEN** a ticket has `complexity = "complex"` and `openspec_available = false`
- **THEN** the flow indicator shows "Direct" as recommended with "Complex" as secondary context
- **AND** a warning is shown: "Planning unavailable — OpenSpec not detected in this repo"

### Requirement: Opt-in provisioning confirm dialog
The dashboard SHALL show a confirmation dialog when a user clicks "Plan" on a ticket where `openspec_available = false`. The dialog explains that OpenSpec skills will be provisioned into the worktree for planning purposes only and won't be committed to the repo.

#### Scenario: User confirms provisioning
- **WHEN** the user clicks "Plan" on a ticket with `openspec_available = false`
- **AND** the confirm dialog appears
- **AND** the user clicks "OK"
- **THEN** the planning pipeline is triggered with a flag indicating provisioning is needed

#### Scenario: User cancels provisioning
- **WHEN** the user clicks "Plan" on a ticket with `openspec_available = false`
- **AND** the confirm dialog appears
- **AND** the user clicks "Cancel"
- **THEN** no action is taken and the ticket remains in `assessed` state
