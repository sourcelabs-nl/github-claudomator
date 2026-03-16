## 1. Update .gitignore

- [ ] 1.1 Add `dashboard/next-env.d.ts` entry to root `.gitignore` (place it alongside the existing `dashboard/.next/` entry)

## 2. Remove from git tracking

- [ ] 2.1 Run `git rm --cached dashboard/next-env.d.ts` to untrack the file while preserving the local copy

## 3. Verification

- [ ] 3.1 Verify `dashboard/next-env.d.ts` no longer appears in `git ls-files`
- [ ] 3.2 Verify the local file still exists on disk
