-- =====================================================================
-- 0002: business rules, row level security, audit, matching, views
-- =====================================================================

-- ---------- Small helpers --------------------------------------------
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger trg_req_touch  before update on requirements  for each row execute function touch_updated_at();
create trigger trg_con_touch  before update on contractors   for each row execute function touch_updated_at();
create trigger trg_mob_touch  before update on mobilisations for each row execute function touch_updated_at();

-- Fill org_id from the logged-in user and refuse writes into another org.
-- auth.uid() is null only for the service role (server-side jobs, imports).
create or replace function enforce_org() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    if new.org_id is null then raise exception 'org_id required for service writes'; end if;
    return new;
  end if;
  new.org_id := coalesce(new.org_id, current_org_id());
  if new.org_id is distinct from current_org_id() then
    raise exception 'cross-organisation write refused';
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['projects','requirements','contractors','contractor_import_rows',
                           'mobilisations','call_logs','site_verifications'] loop
    execute format('create trigger trg_%s_org before insert or update on %I for each row execute function enforce_org()', t, t);
  end loop;
end $$;

-- ---------- Requirement approval rule --------------------------------
-- Only Project Head / Management / Admin can approve or reject.
create or replace function guard_requirement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.raised_by := coalesce(new.raised_by, auth.uid());
    if new.status not in ('draft','pending_approval') and auth.uid() is not null
       and not has_role('project_head','management','admin') then
      raise exception 'new requirements start as draft or pending approval';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status
     and new.status in ('approved','rejected') then
    if auth.uid() is not null and not has_role('project_head','management','admin') then
      raise exception 'only a Project Head or Management can approve or reject';
    end if;
    if new.status = 'rejected' and coalesce(trim(new.rejection_reason),'') = '' then
      raise exception 'a rejection needs a reason';
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;
  if new.status = 'approved' and new.approved_at is null then
    new.approved_by := coalesce(new.approved_by, auth.uid());
    new.approved_at := now();
  end if;
  return new;
end $$;
create trigger trg_req_guard before insert or update on requirements
  for each row execute function guard_requirement();

-- ---------- Mobilisation stage rules ----------------------------------
-- 'verified' can only be set by a site verification record.
-- 'dropped' needs a reason. Every stage change is written to the timeline.
create or replace function guard_mobilisation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage = 'verified' and (tg_op = 'INSERT' or old.stage <> 'verified')
     and coalesce(current_setting('app.via_site_verification', true), '') <> 'on' then
    raise exception 'Verified is set only by a site verification';
  end if;
  if new.stage = 'dropped' and coalesce(trim(new.drop_reason),'') = '' then
    raise exception 'dropping a contractor needs a reason';
  end if;
  return new;
end $$;
create trigger trg_mob_guard before insert or update on mobilisations
  for each row execute function guard_mobilisation();

create or replace function log_mobilisation_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    insert into mobilisation_events(mobilisation_id, from_stage, to_stage, changed_by, note)
    values (new.id, case when tg_op = 'UPDATE' then old.stage end, new.stage, auth.uid(),
            case when new.stage = 'dropped' then new.drop_reason else new.pending_reason end);
  end if;
  return new;
end $$;
create trigger trg_mob_events after insert or update on mobilisations
  for each row execute function log_mobilisation_stage();

-- A site verification records the headcount present (cumulative, latest wins)
-- and moves the mobilisation to Verified.
create or replace function apply_site_verification() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.verified_by := coalesce(auth.uid(), new.verified_by);
  perform set_config('app.via_site_verification', 'on', true);
  update mobilisations set stage = 'verified' where id = new.mobilisation_id and stage <> 'verified';
  perform set_config('app.via_site_verification', 'off', true);
  return new;
end $$;
create trigger trg_sv_apply before insert on site_verifications
  for each row execute function apply_site_verification();

-- ---------- Call outcome side effects ---------------------------------
create or replace function apply_call_outcome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.caller_user_id := coalesce(new.caller_user_id, auth.uid());
  if new.outcome = 'do_not_call' then
    update contractors set do_not_call = true where id = new.contractor_id;
  end if;
  if new.mobilisation_id is not null then
    update mobilisations
       set next_action    = coalesce(new.next_action, next_action),
           next_action_at = coalesce(new.next_action_at, next_action_at),
           stage = case
             when stage in ('identified') and new.outcome in ('interested','partially_interested') then 'interested'::mobilisation_stage
             when stage in ('identified') then 'contacted'::mobilisation_stage
             else stage end
     where id = new.mobilisation_id;
  end if;
  return new;
end $$;
create trigger trg_call_apply before insert on call_logs
  for each row execute function apply_call_outcome();

-- ---------- Audit trail ------------------------------------------------
create or replace function write_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  insert into audit_log(org_id, table_name, row_id, action, actor, old_data, new_data)
  values ((r->>'org_id')::uuid, tg_table_name, r->>'id', tg_op, auth.uid(),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['requirements','contractors','mobilisations','site_verifications','profiles','projects'] loop
    execute format('create trigger trg_%s_audit after insert or update or delete on %I for each row execute function write_audit()', t, t);
  end loop;
end $$;

-- ---------- Row level security ----------------------------------------
-- Performance: every helper call is wrapped in (select ...) so Postgres runs it
-- once per query instead of once per row.
alter table organisations         enable row level security;
alter table profiles              enable row level security;
alter table projects              enable row level security;
alter table project_members       enable row level security;
alter table trades                enable row level security;
alter table requirements          enable row level security;
alter table contractors           enable row level security;
alter table contractor_trades     enable row level security;
alter table contractor_import_rows enable row level security;
alter table mobilisations         enable row level security;
alter table mobilisation_events   enable row level security;
alter table call_logs             enable row level security;
alter table site_verifications    enable row level security;
alter table audit_log             enable row level security;

-- Roles that work the contractor database (site engineers excluded).
create or replace function is_ho() returns boolean language sql stable as $$
  select has_role('telecaller','dgm','project_head','management','admin') $$;

create policy org_read on organisations for select using (id = (select current_org_id()));

create policy prof_read  on profiles for select using (org_id = (select current_org_id()));
create policy prof_admin on profiles for all using (org_id = (select current_org_id()) and (select has_role('admin')))
  with check (org_id = (select current_org_id()) and (select has_role('admin')));

create policy proj_read  on projects for select using (org_id = (select current_org_id()));
create policy proj_write on projects for all
  using (org_id = (select current_org_id()) and (select has_role('admin','management','project_head')))
  with check (org_id = (select current_org_id()) and (select has_role('admin','management','project_head')));

create policy pm_read  on project_members for select
  using (exists (select 1 from projects p where p.id = project_id and p.org_id = (select current_org_id())));
create policy pm_write on project_members for all
  using ((select has_role('admin','management','project_head')) and exists (select 1 from projects p where p.id = project_id and p.org_id = (select current_org_id())))
  with check ((select has_role('admin','management','project_head')) and exists (select 1 from projects p where p.id = project_id and p.org_id = (select current_org_id())));

create policy trade_read  on trades for select to authenticated using (true);
create policy trade_write on trades for all using ((select has_role('admin'))) with check ((select has_role('admin')));

create policy req_read   on requirements for select using (org_id = (select current_org_id()));
create policy req_insert on requirements for insert
  with check (org_id = (select current_org_id()) and (select has_role('site_engineer','dgm','project_head','management','admin')));
create policy req_update on requirements for update
  using (org_id = (select current_org_id()) and (select has_role('site_engineer','dgm','project_head','management','admin')))
  with check (org_id = (select current_org_id()));

-- Contractor phone numbers are a strategic asset: site engineers see only
-- contractors already mobilising to one of their projects.
create policy con_read on contractors for select using (
  org_id = (select current_org_id()) and (
    (select is_ho()) or exists (
      select 1 from mobilisations m join requirements r on r.id = m.requirement_id
      join project_members pm on pm.project_id = r.project_id
      where m.contractor_id = contractors.id and pm.user_id = (select auth.uid()))));
create policy con_insert on contractors for insert with check (org_id = (select current_org_id()) and (select is_ho()));
create policy con_update on contractors for update using (org_id = (select current_org_id()) and (select is_ho())) with check (org_id = (select current_org_id()));
create policy con_delete on contractors for delete using (org_id = (select current_org_id()) and (select has_role('admin')));

create policy ct_read  on contractor_trades for select
  using ((select is_ho()) or exists (select 1 from contractors c where c.id = contractor_id));
create policy ct_write on contractor_trades for all
  using ((select is_ho()) and exists (select 1 from contractors c where c.id = contractor_id and c.org_id = (select current_org_id())))
  with check ((select is_ho()) and exists (select 1 from contractors c where c.id = contractor_id and c.org_id = (select current_org_id())));

create policy imp_all on contractor_import_rows for all
  using (org_id = (select current_org_id()) and (select has_role('admin','management')))
  with check (org_id = (select current_org_id()) and (select has_role('admin','management')));

create policy mob_read   on mobilisations for select using (org_id = (select current_org_id()));
create policy mob_insert on mobilisations for insert with check (org_id = (select current_org_id()) and (select is_ho()));
create policy mob_update on mobilisations for update
  using (org_id = (select current_org_id()) and ((select is_ho()) or (select has_role('site_engineer'))))
  with check (org_id = (select current_org_id()));

create policy mev_read on mobilisation_events for select
  using (exists (select 1 from mobilisations m where m.id = mobilisation_id));

-- Call logs are append-only for everyone except admin corrections.
create policy call_read   on call_logs for select using (org_id = (select current_org_id()));
create policy call_insert on call_logs for insert with check (org_id = (select current_org_id()) and (select is_ho()));
create policy call_fix    on call_logs for update using (org_id = (select current_org_id()) and (select has_role('admin')));

create policy sv_read   on site_verifications for select using (org_id = (select current_org_id()));
create policy sv_insert on site_verifications for insert
  with check (org_id = (select current_org_id()) and (select has_role('site_engineer','dgm','project_head','admin')));

create policy audit_read on audit_log for select
  using (org_id = (select current_org_id()) and (select has_role('management','admin')));

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update, delete on mobilisation_events, audit_log from authenticated;

-- ---------- Progress views (respect RLS of the caller) ----------------
create or replace view v_mobilisation_headcount with (security_invoker = true) as
select m.*,
       coalesce(sv.reported_skilled, 0)   as verified_skilled,
       coalesce(sv.reported_unskilled, 0) as verified_unskilled
from mobilisations m
left join lateral (
  select reported_skilled, reported_unskilled from site_verifications s
  where s.mobilisation_id = m.id order by verified_on desc, created_at desc limit 1
) sv on true;

create or replace view v_requirement_progress with (security_invoker = true) as
select r.id as requirement_id, r.org_id, r.project_id, r.trade_id, r.status, r.required_by, r.priority,
       r.skilled_count + r.unskilled_count as required,
       coalesce(sum(h.committed_skilled + h.committed_unskilled)
                filter (where h.stage not in ('identified','contacted','dropped')), 0) as committed,
       coalesce(sum(h.verified_skilled + h.verified_unskilled), 0) as verified,
       greatest(r.skilled_count + r.unskilled_count
                - coalesce(sum(h.verified_skilled + h.verified_unskilled), 0), 0) as shortfall
from requirements r
left join v_mobilisation_headcount h on h.requirement_id = r.id
group by r.id;

create or replace view v_project_shortfall with (security_invoker = true) as
select p.id as project_id, p.org_id, p.name,
       count(v.requirement_id) filter (where v.status in ('approved','partially_filled')) as open_requirements,
       coalesce(sum(v.required)  filter (where v.status in ('approved','partially_filled')), 0) as required,
       coalesce(sum(v.committed) filter (where v.status in ('approved','partially_filled')), 0) as committed,
       coalesce(sum(v.verified)  filter (where v.status in ('approved','partially_filled')), 0) as verified,
       coalesce(sum(v.shortfall) filter (where v.status in ('approved','partially_filled')), 0) as shortfall
from projects p
left join v_requirement_progress v on v.project_id = p.id
group by p.id;

grant select on v_mobilisation_headcount, v_requirement_progress, v_project_shortfall to authenticated;

-- ---------- Matching engine v1 ----------------------------------------
-- Transparent score out of 100. Weights are starting assumptions to tune
-- with pilot data. Runs as definer for speed (no per-row RLS), so it checks
-- access itself: only HO roles, only requirements of the caller's organisation.
create or replace function haversine_km(lat1 numeric, lon1 numeric, lat2 numeric, lon2 numeric)
returns numeric language sql immutable as $$
  select (6371 * 2 * asin(sqrt(
    power(sin(radians((lat2 - lat1) / 2)), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians((lon2 - lon1) / 2)), 2))))::numeric
$$;

create or replace function match_contractors(p_requirement uuid, p_limit int default 50)
returns table (
  contractor_id uuid, contact_name text, firm_name text, city text,
  score numeric, reliability_pts numeric, distance_pts numeric, capacity_pts numeric,
  availability_pts numeric, response_pts numeric,
  distance_km numeric, past_jobs int, reliability_ratio numeric,
  in_pipeline boolean, reason text)
language sql stable security definer set search_path = public as $$
with req as (
  select r.*, p.latitude plat, p.longitude plon from requirements r join projects p on p.id = r.project_id
  where r.id = p_requirement and r.org_id = current_org_id() and is_ho()
),
-- Hard filters first; every per-contractor lookup below uses an index on contractor_id.
cands as (
  select c.* from contractors c, req
  where c.org_id = req.org_id and not c.do_not_call and c.status <> 'blacklisted'
    and exists (select 1 from contractor_trades ct join trades t on t.id = ct.trade_id
                where ct.contractor_id = c.id and (t.id = req.trade_id or t.parent_id = req.trade_id))
),
enriched as (
  select c.*, h.jobs, h.ratio, k.n, k.answered, k.recent_no, lc.outcome last_outcome
  from cands c
  left join lateral (
    select count(*)::int jobs,
           least(1, sum(v.verified_skilled + v.verified_unskilled)::numeric
                    / nullif(sum(v.committed_skilled + v.committed_unskilled), 0)) ratio
    from v_mobilisation_headcount v
    where v.contractor_id = c.id and v.requirement_id <> p_requirement
      and v.stage in ('mobilised','reported','verified','dropped')
      and v.committed_skilled + v.committed_unskilled > 0
  ) h on true
  left join lateral (
    select count(*) n,
           count(*) filter (where cl.outcome not in ('no_answer','wrong_number')) answered,
           bool_or(cl.outcome in ('not_interested','rate_mismatch') and cl.created_at > now() - interval '14 days') recent_no
    from call_logs cl where cl.contractor_id = c.id and cl.created_at > now() - interval '90 days'
  ) k on true
  left join lateral (
    select cl.outcome from call_logs cl where cl.contractor_id = c.id order by cl.created_at desc limit 1
  ) lc on true
),
scored as (
  select c.id, c.contact_name, c.firm_name, c.city,
    case when coalesce(c.jobs,0) = 0 or c.ratio is null then 12 else round(30 * c.ratio, 1) end rel,
    case when c.latitude is null or req.plat is null then 8
         else round(25 * greatest(0, least(1, 1 - (haversine_km(c.latitude, c.longitude, req.plat, req.plon) - 50) / 450)), 1) end dist,
    case when c.skilled_strength is null and c.unskilled_strength is null then 10
         else round(20 * (
           case when req.skilled_count = 0 then 1 else least(1, coalesce(c.skilled_strength,0)::numeric / req.skilled_count) end +
           case when req.unskilled_count = 0 then 1 else least(1, coalesce(c.unskilled_strength,0)::numeric / req.unskilled_count) end) / 2, 1) end cap,
    case when c.available_from is null then 7 when c.available_from <= req.required_by then 15 else 3 end avail,
    case when coalesce(c.n,0) = 0 then 7
         else greatest(0, round(10 * c.answered::numeric / c.n, 1) - case when c.recent_no then 5 else 0 end) end resp,
    case when c.latitude is null or req.plat is null then null
         else round(haversine_km(c.latitude, c.longitude, req.plat, req.plon), 0) end km,
    coalesce(c.jobs,0) jobs, c.ratio,
    exists (select 1 from mobilisations m where m.requirement_id = p_requirement and m.contractor_id = c.id) inpipe,
    c.skilled_strength sk, c.available_from af
  from enriched c cross join req
  where c.last_outcome is distinct from 'wrong_number'
)
select id, contact_name, firm_name, city,
       rel + dist + cap + avail + resp, rel, dist, cap, avail, resp, km, jobs, round(ratio, 2), inpipe,
       concat_ws(' · ',
         case when jobs = 0 then 'No past jobs (neutral)'
              else round(ratio * 100) || '% verified on ' || jobs || ' past job' || case when jobs > 1 then 's' end end,
         case when km is null then 'location unknown' else km || ' km away' end,
         case when sk is null then 'gang size unknown' else sk || ' skilled usually' end,
         case when af is null then 'availability unknown' else 'free from ' || to_char(af, 'DD Mon') end)
from scored
order by inpipe, rel + dist + cap + avail + resp desc
limit p_limit
$$;
grant execute on function match_contractors(uuid, int) to authenticated;
