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

- Speed pass (user requirement: database must be fast). Benchmark `test/run_bench.sh` at realistic volume:
  12,000 contractors, 600 requirements, 6,000 pipeline rows, 60,000 call logs. Local Postgres 16, warm cache.

  | Query | Before | After |
  | --- | --- | --- |
  | Ranked contractors for a requirement | 3,054 ms | ~100 ms |
  | Contractor list page (50 rows) | 336 ms | 1.6 ms |
  | Site engineer contractor check | 374 ms | 26 ms |
  | Management dashboard | 31 ms | 11 ms |
  | Call queue follow-ups | 1.2 ms | 1.0 ms |

  Changes: RLS helpers wrapped in `(select ...)` so they run once per query; indexes for list, queue and RLS joins;
  matching rewritten with per-contractor index lookups and run as definer with explicit org/role checks (test T15).

- Roles confirmed by owner: Admin; Management read-only; Project Head approves own projects only; DGM/Site Engineer
  raise and verify on own sites only; Telecaller. Migration 0006 enforces this in the database (tests T16-T18).
- Login: email one-time code (no passwords; only admin-added users), password kept for demo logins. Admin screens for
  users (creates logins with the server-only secret key) and projects.
- Migration 0007: Supabase security advisor fixes (fixed search_path, no /rpc access to trigger functions, helpers
  signed-in only).
- Live: migrations 0001-0005 + organisation + demo data applied to Supabase Mumbai on 13 Dec 2026.

**Pending**
- Apply migrations to Supabase (needs go-ahead), create first users, end-to-end test on a phone.
- Run the importer on the real sheet export and review the report.
- Telecaller workspace (call queue, ranked contractors, outcome logging) and pipeline stage updates.
- Site verification screen with photo upload.

**Blocked**
- Nothing.
