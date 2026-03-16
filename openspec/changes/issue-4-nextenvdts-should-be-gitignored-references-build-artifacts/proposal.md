## Why

`dashboard/next-env.d.ts` is checked into git, but Next.js auto-generates it on every `dev`/`build` run. The committed version references `.next/types/routes.d.ts` — a build artifact inside the already-gitignored `.next/` directory. After running `next dev` with Next.js 15, the file gets mutated (e.g., switching to `import "./.next/dev/types/routes.d.ts"`), creating noisy git diffs on every developer's machine.

## What Changes

- Add `dashboard/next-env.d.ts` to the root `.gitignore`
- Remove `dashboard/next-env.d.ts` from git tracking (`git rm --cached`)
- The file will continue to be regenerated locally by Next.js and picked up by `tsconfig.json` — no functional change

## Capabilities

### New Capabilities

(none — this is a repo hygiene fix, not a new capability)

### Modified Capabilities

(none — no spec-level behavior changes; the dashboard functionality is unaffected)

## Impact

- **Repository**: `dashboard/next-env.d.ts` will no longer appear in git history going forward; existing history is unaffected
- **Developer workflow**: Developers will no longer see noisy diffs from this file after running `next dev` or `next build`
- **Build/CI**: No impact — Next.js regenerates the file automatically on `dev`/`build`; `tsconfig.json` already includes it via `"next-env.d.ts"` in the `include` array
