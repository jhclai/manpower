# Development log

## 2026-12-13
**Done and tested**
- Database schema (12 core tables), business rules, row-level security, audit trail, matching function, progress views.
  Tested locally against Postgres 16 with `test/rules_test.sql`: all 13 checks pass
  (approval only by Project Head, rejection needs reason, org isolation for read and write,
  site engineers cannot see the contractor database, Verified only via site verification,
  drop needs reason, Do-not-call removes contractor from matching, shortfall maths).
- Next.js app scaffold: login, role-based home, raise requirement (mobile), approvals, management dashboard.
  `next build` and `eslint` pass. **Not yet run against the real Supabase project.**

**Added on branch feature/telecaller-workspace**
- Telecaller call queue (open requirements + follow-ups due today), requirement workspace
  (ranked contractors with score breakdown, add to pipeline, tap-to-call, WhatsApp click-to-chat,
  13 outcome codes with confirmed/unconfirmed/estimated labels, next action, stage changes).
- Site verification screen (headcount present; photo upload still pending).
- Migration 0004: rate finalisation and work order stages need Project Head / Management (test T14 passes).

**Pending**
- Apply migrations to Supabase (needs go-ahead), create first users, end-to-end test on a phone.
- Contractor import from the Google Sheet (dedup by phone, invalid numbers flagged).
- Telecaller workspace (call queue, ranked contractors, outcome logging) and pipeline stage updates.
- Site verification screen with photo upload.

**Blocked**
- Nothing.
