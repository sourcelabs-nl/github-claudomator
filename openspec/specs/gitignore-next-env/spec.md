# gitignore-next-env Specification

## Purpose
TBD - created by archiving change issue-4-nextenvdts-should-be-gitignored-references-build-artifacts. Update Purpose after archive.
## Requirements
### Requirement: next-env.d.ts SHALL be gitignored
The root `.gitignore` SHALL contain an entry for `dashboard/next-env.d.ts` to prevent the auto-generated Next.js type declaration file from being tracked in version control.

#### Scenario: .gitignore contains the entry
- **WHEN** a developer inspects the root `.gitignore`
- **THEN** it SHALL include `dashboard/next-env.d.ts` as an ignored path

#### Scenario: File is not tracked by git
- **WHEN** a developer runs `git status` after the change is applied
- **THEN** `dashboard/next-env.d.ts` SHALL NOT appear as a tracked or modified file

#### Scenario: Fresh clone has no next-env.d.ts
- **WHEN** a developer clones the repository fresh
- **THEN** `dashboard/next-env.d.ts` SHALL NOT be present in the working tree
- **THEN** running `next dev` or `next build` in the `dashboard/` directory SHALL regenerate the file automatically

#### Scenario: TypeScript compilation still works
- **WHEN** `dashboard/next-env.d.ts` is regenerated locally by Next.js
- **THEN** `dashboard/tsconfig.json` SHALL pick it up via its existing `include` configuration without requiring the file to be committed

