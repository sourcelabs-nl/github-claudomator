# assessment-complexity Specification

## Purpose
TBD - created by archiving change assessment-complexity-gate. Update Purpose after archive.
## Requirements
### Requirement: Classify ticket complexity during assessment
The assessment SHALL classify each ticket as `"simple"` or `"complex"` based on heuristic criteria applied during the clarity check phase. A ticket is classified as `"simple"` only when ALL of the following are true:
- The implementation touches 1–2 files
- There are 1–3 concrete implementation steps
- The change is a bug fix, typo correction, config change, or small behavioral tweak
- No new APIs, data model changes, or new dependencies are introduced
- The change is low risk — easy to review and revert

If any criterion is not met, or if there is doubt, the ticket SHALL be classified as `"complex"`.

#### Scenario: Simple bug fix
- **WHEN** the assessment determines a ticket requires changing one file to fix a clearly identified bug
- **THEN** the assessment output includes `"complexity": "simple"`

#### Scenario: Multi-file feature
- **WHEN** the assessment determines a ticket requires changes across 4+ files and introduces a new API endpoint
- **THEN** the assessment output includes `"complexity": "complex"`

#### Scenario: Ambiguous complexity defaults to complex
- **WHEN** the assessment cannot confidently determine whether the ticket is simple or complex
- **THEN** the assessment output includes `"complexity": "complex"`

### Requirement: Include complexity in assessment JSON output
The assessment JSON output SHALL include a `"complexity"` field with value `"simple"` or `"complex"` for all tickets assessed as `"clear"`. Tickets assessed as `"needs_clarification"` or `"rejected"` SHALL NOT include the complexity field.

#### Scenario: Clear ticket includes complexity
- **WHEN** a ticket is assessed as `"clear"`
- **THEN** the JSON output includes `"complexity": "simple"` or `"complexity": "complex"`

#### Scenario: Unclear ticket omits complexity
- **WHEN** a ticket is assessed as `"needs_clarification"`
- **THEN** the JSON output does not include a `"complexity"` field

