---
name: lookmee-release
description: >-
  Runbook for shipping updates to LOOKMEE Check In-Out. Use whenever deploying
  new features or bugfixes so teachers and students automatically receive What's New
  notifications, security checks pass, and the production build succeeds on Windows.
---

# LOOKMEE Release & Update Notification Runbook

Follow these steps whenever shipping a user-facing update or bugfix in this repository.

## Steps

1. **Update Release Notes (`src/data/changelog.ts`)**
   - Prepend a new entry to `APP_RELEASES` with a bumped `version` (`YYYY.MM.DD` or `YYYY.MM.DD-N`), Thai `date`, concise `title`, and role-scoped `items` (`audience: "all" | "teacher" | "student"`, `badge: "new" | "improve" | "fix"`).
   - Keep student-facing items free of internal teacher/admin jargon.

2. **Sync Live Version Manifest (`public/version.json`)**
   - Update `version`, `date`, and `title` in `public/version.json` to match `APP_RELEASES[0]` exactly so open tabs detect the new deployment automatically.

3. **Run Verification Gates**
   - Validate JSON files:
     `node -e "JSON.parse(require('fs').readFileSync('public/manifest.webmanifest','utf8')); JSON.parse(require('fs').readFileSync('public/version.json','utf8')); console.log('JSON OK');"`
   - Check for leaked secrets:
     `npm run check-secrets`
   - Run TypeScript check:
     `npx tsc --noEmit`
   - Run Windows-safe Next.js production build:
     `npx next build --webpack`

4. **Check Regressions & Deploy**
   - Inspect `git status` and `git diff --stat` to confirm no unintended changes to scanner files (`src/components/scanner.tsx`, `src/components/student-scan.tsx`, `src/lib/face.ts`) or `.env*` files.
   - Stage only intended files, commit with a conventional commit message, and push to `origin/main` for Vercel auto-deploy.
