# Manpower Mobilisation Platform (MVP v1)

Internal web app that turns approved site manpower requirements into **verified workers reported at site**.

- Plan, modules and architecture: see the project doc "Mobilisation platform: modules, architecture and UI".
- Stack: Next.js (App Router) + Supabase (Postgres, Auth, Storage), region ap-south-1 (Mumbai).
- Security model: the app uses the logged-in user's session only. Postgres row-level security
  enforces organisation isolation and role rules. No service key is used by the web app.

## Repository layout

| Path | What |
| --- | --- |
| `supabase/migrations/` | Database schema, business rules, RLS, matching function, views, trade list |
| `test/` | Local database rule tests (`run_db_tests.sh`) against a plain Postgres with a Supabase auth stub |
| `src/app/` | Screens: login, site (raise requirement), approvals, dashboard |
| `src/lib/providers/` | Vendor adapters (voice, WhatsApp). Swap a vendor by writing one adapter |
| `src/lib/labels.ts` | All UI words, ready for Tamil, Telugu and Hindi |
| `docs/DEVLOG.md` | Development log: done, pending, blocked |

## Setup

1. Apply `supabase/migrations/*.sql` in order to the Supabase project (SQL editor or `supabase db push`).
2. Copy `.env.example` to `.env.local` and fill in the project URL and **publishable** key.
3. `npm install && npm run dev`.
4. Create users in Supabase Auth, then add a row in `profiles` (org, name, role) for each, and
   `project_members` rows linking site users to their projects.

## Tests

```bash
# needs a local Postgres 15+; run as a user that can create databases
./test/run_db_tests.sh
```

The app is a static site with no server: never put a Supabase secret/service key anywhere in this project.
