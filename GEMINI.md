---
description: Core guardrails, domain invariants, and Windows/Supabase quirks for LOOKMEE Check In-Out.
---

# LOOKMEE Check In-Out — Project Rules

## 1. Data Safety & Teacher/Student Records
- **Never delete or overwrite** existing student scores (`submissions`), attendance records (`attendance_records`), leave requests (`leave_requests`), or active student profiles without explicit user confirmation.
- When syncing assignments across classrooms in the same grade level (`syncAssignmentsAcrossGradeLevel` / `applyTemplateToGroups`), match by title to update in place, preserve any column with `submissions > 0`, and only remove empty duplicates (`0 submissions`).
- All teacher-facing and student-facing UI copy, notices, and confirmations must be in clear, natural Thai.

## 2. Domain & UX Invariants
- **Grade-level grading model**: Classrooms in the same grade level and subject share a uniform assignment structure and column order.
- **Attendance summaries**: Both student (`/student`) and teacher (`/reports`) cumulative attendance summaries default to the **current academic term** (with weekend exclusion and weekday approved-leave deduplication), not only the current calendar month.
- **Scanner protection**: Never auto-open modals/popups on camera scanning routes (`/scanner`, `/student/scan`); keep `autoOpen={false}` on `UpdateNotice` and avoid obstructing camera initialization.
- **Mobile & PWA compatibility**: Keep the publishable Supabase fallback (`sb_publishable_...`, protected by RLS) in `src/lib/supabase/client.ts` so mobile/tablet PWA and Vercel users connect reliably without local `.env` files.

## 3. Supabase & RPC Constraints
- Always pass `p_month` explicitly when calling `my_history` RPC (`{ p_code: code, p_month: month ?? null }`); omitting `p_month` triggers `PGRST203` overload ambiguity on the live database.
- `school_terms` and `absence_limits` have `TO authenticated` RLS policies; anonymous student pages must fall back to `defaultThaiTerm()` from `src/lib/terms.ts`.
- Do not assume `SUPABASE_ACCESS_TOKEN` in `.env.local` is valid for automated SQL migrations; verify or build against currently deployed RPCs/RLS unless a valid token is provided.

## 4. Secret Protection
- Never track `.env` or `.env.local` in Git (only `.env.example` may be tracked). Never commit `sbp_...`, `sb_secret_...`, or service-role keys.
- Run `npm run check-secrets` before committing changes.

## 5. Windows Build & Verification
- Next.js Turbopack may panic in Windows subprocesses; verify production builds with `npx next build --webpack`.
- Always run `npx tsc --noEmit` and `npx next build --webpack` before pushing changes.
