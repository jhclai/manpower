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

- Contractor importer (`npm run import:contractors -- workbook.xlsx --org <uuid>`): reads every trade tab of the
  client sheet export, normalises phones to +91, merges duplicates across tabs (one contractor, many trades),
  keeps every raw row, writes reviewable SQL plus a per-row CSV report. Migration 0005 maps the sheet's 44 tabs to trades.
  Tested with a synthetic workbook (`npm run test:import`) and loaded into a test database; re-running does not duplicate contractors.

**Pending**
- Apply migrations to Supabase (needs go-ahead), create first users, end-to-end test on a phone.
- Run the importer on the real sheet export and review the report.
- Telecaller workspace (call queue, ranked contractors, outcome logging) and pipeline stage updates.
- Site verification screen with photo upload.

**Blocked**
- Nothing.
