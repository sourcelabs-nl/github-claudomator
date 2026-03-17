## MODIFIED Requirements

### Requirement: Manual approval before planning
The dashboard SHALL require explicit user action to start planning. A "Start" button SHALL be shown on tickets in the `assessed` or `blocked` state. Planning does not begin until the user clicks "Start". Additionally, an "Implement" button SHALL be shown on tickets in the `assessed` state, allowing direct implementation without planning.

#### Scenario: User starts planning for an assessed ticket
- **WHEN** the user clicks "Start" on a ticket in `assessed` or `blocked` state
- **THEN** the ticket state changes to `planning` and the planning pipeline is triggered

#### Scenario: User triggers direct implementation for an assessed ticket
- **WHEN** the user clicks "Implement" on a ticket in `assessed` state
- **THEN** an implementation dialog appears with an optional instructions text area
- **AND** clicking "Start Implementation" triggers the pipeline directly (skipping planning)

#### Scenario: Assessed ticket is not planned or implemented automatically
- **WHEN** a ticket reaches `assessed` state after auto-assessment
- **THEN** it remains in `assessed` state until the user explicitly clicks "Start" or "Implement"

### Requirement: Trigger implementation after plan review
The dashboard SHALL provide an "Implement" button for tickets in `plan_ready` state. Clicking it opens a dialog where the user can optionally provide additional instructions, then triggers the implementation pipeline.

#### Scenario: User triggers implementation
- **WHEN** the user clicks "Implement" on a ticket in `plan_ready` state
- **THEN** an implementation dialog appears with an optional instructions text area
- **AND** clicking "Start Implementation" triggers the pipeline, passing any instructions to the implementation script

## ADDED Requirements

### Requirement: Display complexity recommendation
The dashboard SHALL display the ticket's complexity classification on assessed tickets. The recommended action ("Plan" or "Implement") SHALL be visually emphasized based on the complexity value. When complexity is `"simple"`, the "Implement" button is visually emphasized. When complexity is `"complex"`, the "Start" (plan) button is visually emphasized.

#### Scenario: Simple ticket highlights Implement button
- **WHEN** an assessed ticket has `complexity: "simple"`
- **THEN** the "Implement" button is visually emphasized as the recommended action

#### Scenario: Complex ticket highlights Plan button
- **WHEN** an assessed ticket has `complexity: "complex"`
- **THEN** the "Start" (plan) button is visually emphasized as the recommended action

#### Scenario: No complexity value shows both equally
- **WHEN** an assessed ticket has no complexity value (legacy ticket)
- **THEN** both buttons are shown without emphasis on either

### Requirement: Display complexity badge
The dashboard SHALL display a complexity badge on assessed tickets showing "Simple" or "Complex" to inform the user's decision.

#### Scenario: Simple badge shown
- **WHEN** an assessed ticket has `complexity: "simple"`
- **THEN** a "Simple" badge is displayed on the ticket card

#### Scenario: Complex badge shown
- **WHEN** an assessed ticket has `complexity: "complex"`
- **THEN** a "Complex" badge is displayed on the ticket card
