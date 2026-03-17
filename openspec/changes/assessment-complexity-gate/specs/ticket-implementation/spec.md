## ADDED Requirements

### Requirement: Assessment-based implementation prompt
When the implementation script detects no OpenSpec artifacts in the worktree, it SHALL use the assessment summary and steps as implementation instructions instead of invoking `/opsx:apply`. The prompt SHALL wrap the assessment data in an implementation-oriented frame that instructs Claude to implement exactly what is described without expanding scope.

#### Scenario: No OpenSpec artifacts present
- **WHEN** implementation starts and no OpenSpec change directory exists in the worktree
- **THEN** the script uses the assessment summary and steps as the implementation brief

#### Scenario: OpenSpec artifacts present
- **WHEN** implementation starts and an OpenSpec change directory exists in the worktree
- **THEN** the script uses the existing `/opsx:apply` prompt path

### Requirement: Simple implementation skips verification and archive
When implementing from assessment data (no OpenSpec artifacts), the implementation script SHALL skip the `/opsx:verify` and `/opsx:archive` steps since there are no OpenSpec artifacts to verify against or archive. The test and lint checks in the implementation prompt serve as the quality gate.

#### Scenario: Simple implementation skips verify
- **WHEN** implementation completes using the assessment-based prompt
- **THEN** the `/opsx:verify` step is skipped

#### Scenario: Simple implementation skips archive
- **WHEN** implementation completes using the assessment-based prompt
- **THEN** the `/opsx:archive` step is skipped

#### Scenario: Full implementation runs verify and archive
- **WHEN** implementation completes using the `/opsx:apply` prompt
- **THEN** the `/opsx:verify` and `/opsx:archive` steps run as before

### Requirement: Assessment data passed to implementation script
The implementation script SHALL accept the assessment summary and steps as additional parameters when invoked for direct implementation. These are passed by the API route from the ticket's stored assessment data.

#### Scenario: Assessment data provided for direct implementation
- **WHEN** the API triggers implementation for an assessed ticket
- **THEN** the assessment summary and steps are passed to the implementation script

#### Scenario: No assessment data for planned implementation
- **WHEN** the API triggers implementation for a plan_ready ticket
- **THEN** no assessment data parameters are passed (script uses OpenSpec artifacts)
