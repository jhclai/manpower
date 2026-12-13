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

## 13 Dec 2026 (later): GitHub Pages, no server

- Owner wants hosting on GitHub only (no Netlify). The app is now a static site (Next.js static export,
  `output: "export"`, served under `/manpower`). Every screen is a browser page that talks to Supabase with the
  public key; all permissions are enforced by row-level security and triggers (unchanged, tests T1-T19 pass).
- No secret key anywhere. "Add user" became "Invite user" (migration 0009): the admin adds an invitation; a database
  trigger refuses sign-up for emails not invited, and on first sign-in creates the profile and project access (T19).
  Admin sees emails through `admin_user_emails()` (admins of the same organisation only).
- Migration 0008: entities (JHCL, JH, JHLLP, ...), project status Mobilization / Ongoing / Completed, no new
  requirements on completed projects. Dashboard and Projects screen group by entity, then city; completed hidden.
- The owner's real project list (seed 004) is kept out of the repo (.gitignore) because the repo may become public.
- Deploy: `NEXT_PUBLIC_BASE_PATH=/manpower npx next build`, then push `out/` to the `gh-pages` branch.
- Checks: eslint clean, build clean, DB tests T1-T19 as expected, benchmark unchanged (matching ~104 ms).

**Pending**
- Apply 0008, 0009 and the project list to Supabase; end-to-end test of the live site on a phone.
- Run the importer on the real sheet export and review the report.
- Site verification screen with photo upload.

**Blocked**
- Nothing.
