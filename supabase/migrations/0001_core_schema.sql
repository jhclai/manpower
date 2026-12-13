-- =====================================================================
-- Manpower Mobilisation Platform – core schema (MVP v1)
-- Target: Supabase Postgres. Every business row carries org_id so the
-- product can become multi-tenant without a rebuild. Row Level Security
-- (RLS) enforces tenant isolation in the database, not only in the UI.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Enumerations ---------------------------------------------
create type app_role as enum ('management','project_head','dgm','site_engineer','telecaller','admin');

create type requirement_status as enum
  ('draft','pending_approval','approved','rejected','partially_filled','filled','cancelled','closed');

-- Pipeline stages, in order. 'dropped' is terminal-negative.
create type mobilisation_stage as enum
  ('identified','contacted','interested','site_visit','rate_finalised',
   'work_order','travel_confirmed','mobilised','reported','verified','dropped');

-- The 13 structured call outcomes from the product brief.
create type call_outcome as enum
  ('interested','partially_interested','not_available','available_later',
   'rate_mismatch','transport_issue','accommodation_issue','advance_required',
   'wrong_number','no_answer','callback_requested','not_interested','do_not_call');

create type call_channel   as enum ('phone','whatsapp','ai_voice','in_person');
create type caller_kind    as enum ('human','ai');
-- AI must never invent facts: every captured figure is labelled.
create type info_confidence as enum ('confirmed','unconfirmed','estimated');
create type contractor_status as enum ('new','contacted','verified','active','inactive','blacklisted');

-- ---------- Tenancy & users ------------------------------------------
create table organisations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

-- One profile per Supabase auth user.
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  org_id      uuid not null references organisations(id),
  full_name   text not null,
  phone       text,
  role        app_role not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index on profiles(org_id);

-- ---------- Helper functions used by RLS ------------------------------
create or replace function current_org_id() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from profiles where id = auth.uid() and is_active
$$;

create or replace function current_app_role() returns app_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and is_active
$$;

create or replace function has_role(variadic roles app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_app_role() = any(roles), false)
$$;

-- ---------- Projects ---------------------------------------------------
create table projects (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organisations(id),
  name            text not null,
  code            text,
  city            text,
  state           text,
  address         text,
  latitude        numeric(9,6),
  longitude       numeric(9,6),
  project_head_id uuid references profiles(id),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (org_id, code)
);
create index on projects(org_id);

create table project_members (
  project_id uuid not null references projects(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  primary key (project_id, user_id)
);

-- ---------- Trades (global lookup, with optional sub-trades) ----------
create table trades (
  id         serial primary key,
  code       text not null unique,
  name       text not null,
  parent_id  int references trades(id),
  sort_order int not null default 100
);

-- ---------- Requirements ----------------------------------------------
create table requirements (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references organisations(id),
  project_id       uuid not null references projects(id),
  trade_id         int  not null references trades(id),
  skilled_count    int  not null default 0 check (skilled_count >= 0),
  unskilled_count  int  not null default 0 check (unskilled_count >= 0),
  required_by      date not null,
  duration_days    int,
  priority         smallint not null default 2 check (priority between 1 and 3), -- 1=urgent
  scope_note       text,
  status           requirement_status not null default 'pending_approval',
  raised_by        uuid not null references profiles(id),
  approved_by      uuid references profiles(id),
  approved_at      timestamptz,
  rejection_reason text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (skilled_count + unskilled_count > 0)
);
create index on requirements(org_id, status);
create index on requirements(project_id);

-- ---------- Contractors (strategic asset) -----------------------------
create table contractors (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null references organisations(id),
  contact_name        text not null,
  firm_name           text,
  phone_e164          text,             -- normalised, e.g. +919876543210
  alt_phone_e164      text,
  whatsapp_e164       text,
  city                text,
  state               text,
  latitude            numeric(9,6),
  longitude           numeric(9,6),
  languages           text[] not null default '{}',  -- ta, te, hi, en ...
  preferred_language  text,
  skilled_strength    int,              -- typical gang strength
  unskilled_strength  int,
  strength_confidence info_confidence not null default 'unconfirmed',
  available_from      date,
  status              contractor_status not null default 'new',
  do_not_call         boolean not null default false,
  whatsapp_consent    boolean not null default false,
  consent_at          timestamptz,
  source              text,             -- 'client_sheet', 'network', 'web', 'referral'
  source_ref          text,             -- e.g. sheet row / Sl no.
  notes               text,
  created_by          uuid references profiles(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
-- Dedup key: one record per phone per organisation.
create unique index contractors_org_phone_uq on contractors(org_id, phone_e164) where phone_e164 is not null;
create index on contractors(org_id, status);
create index on contractors(org_id, city);

create table contractor_trades (
  contractor_id uuid not null references contractors(id) on delete cascade,
  trade_id      int  not null references trades(id),
  is_primary    boolean not null default false,
  primary key (contractor_id, trade_id)
);
create index on contractor_trades(trade_id);

-- Raw rows from spreadsheets land here first; nothing is lost on import.
create table contractor_import_rows (
  id            bigserial primary key,
  org_id        uuid not null references organisations(id),
  batch_label   text not null,
  raw           jsonb not null,
  result        text,                  -- 'inserted','merged','invalid_phone','duplicate_in_batch'
  contractor_id uuid references contractors(id),
  created_at    timestamptz not null default now()
);

-- ---------- Mobilisation pipeline -------------------------------------
create table mobilisations (
  id                       uuid primary key default gen_random_uuid(),
  org_id                   uuid not null references organisations(id),
  requirement_id           uuid not null references requirements(id) on delete cascade,
  contractor_id            uuid not null references contractors(id),
  stage                    mobilisation_stage not null default 'identified',
  committed_skilled        int not null default 0,
  committed_unskilled      int not null default 0,
  commitment_confidence    info_confidence not null default 'unconfirmed',
  expected_reporting_date  date,
  agreed_rate_note         text,        -- captured text only; no commitment by AI
  owner_id                 uuid references profiles(id),
  next_action              text,
  next_action_at           timestamptz,
  pending_reason           text,
  drop_reason              text,
  match_score              numeric(5,1),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (requirement_id, contractor_id)
);
create index on mobilisations(org_id, stage);
create index on mobilisations(next_action_at) where stage not in ('verified','dropped');

-- Immutable timeline of every stage change (who, when, why).
create table mobilisation_events (
  id              bigserial primary key,
  mobilisation_id uuid not null references mobilisations(id) on delete cascade,
  from_stage      mobilisation_stage,
  to_stage        mobilisation_stage not null,
  changed_by      uuid references profiles(id),
  note            text,
  created_at      timestamptz not null default now()
);
create index on mobilisation_events(mobilisation_id);

-- ---------- Calls / interactions --------------------------------------
-- Human telecallers and, later, the AI caller write into the same table.
create table call_logs (
  id                       uuid primary key default gen_random_uuid(),
  org_id                   uuid not null references organisations(id),
  contractor_id            uuid not null references contractors(id),
  requirement_id           uuid references requirements(id),
  mobilisation_id          uuid references mobilisations(id),
  channel                  call_channel not null default 'phone',
  caller                   caller_kind  not null default 'human',
  caller_user_id           uuid references profiles(id),
  provider                 text,          -- e.g. voice/WhatsApp vendor name (v2)
  provider_ref             text,          -- vendor call id / recording ref
  language                 text,
  outcome                  call_outcome not null,
  info_confidence          info_confidence not null default 'unconfirmed',
  offered_skilled          int,
  offered_unskilled        int,
  expected_reporting_date  date,
  expected_rate_note       text,
  needs_transport          boolean,
  needs_accommodation      boolean,
  needs_advance            boolean,
  summary                  text,
  next_action              text,
  next_action_at           timestamptz,
  created_at               timestamptz not null default now()
);
create index on call_logs(contractor_id, created_at desc);
create index on call_logs(requirement_id);
create index on call_logs(org_id, next_action_at);

-- ---------- Site verification (the only proof of mobilisation) --------
create table site_verifications (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references organisations(id),
  mobilisation_id    uuid not null references mobilisations(id) on delete cascade,
  verified_on        date not null default current_date,
  reported_skilled   int not null default 0 check (reported_skilled >= 0),
  reported_unskilled int not null default 0 check (reported_unskilled >= 0),
  verified_by        uuid not null references profiles(id),
  photo_path         text,              -- Supabase Storage object path
  remarks            text,
  created_at         timestamptz not null default now()
);
create index on site_verifications(mobilisation_id);

-- ---------- Generic audit trail ---------------------------------------
create table audit_log (
  id         bigserial primary key,
  org_id     uuid,
  table_name text not null,
  row_id     text not null,
  action     text not null,
  actor      uuid,
  old_data   jsonb,
  new_data   jsonb,
  created_at timestamptz not null default now()
);
create index on audit_log(table_name, row_id);

-- ---------- Indexes for common screens and RLS joins -------------------
create index on contractors(org_id, created_at desc);
create index on mobilisations(contractor_id);
create index on call_logs(mobilisation_id);
create index on project_members(user_id);
