-- =====================================================================
-- 0006: role scopes confirmed by the owner (13 Dec 2026)
--   Admin          adds users and projects; can do everything
--   Management     sees every project and the dashboard; READ-ONLY
--   Project Head   approves requirements for THEIR OWN projects
--   DGM / Site Eng raises requirements and verifies arrivals on THEIR OWN sites
--   Telecaller     calls contractors and logs outcomes
-- =====================================================================

-- Is the current user on this project's team (member, or its named Project Head)?
create or replace function is_on_project(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from project_members where project_id = p_project and user_id = auth.uid())
      or exists (select 1 from projects where id = p_project and project_head_id = auth.uid())
$$;

-- Roles that WORK the contractor database and pipeline (management excluded: read-only).
create or replace function can_mobilise() returns boolean language sql stable as $$
  select has_role('telecaller','dgm','project_head','admin') $$;

-- ---------- Approval: own projects only, management cannot approve ----
create or replace function guard_requirement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.raised_by := coalesce(new.raised_by, auth.uid());
    if auth.uid() is not null then
      if not (has_role('admin') or (has_role('site_engineer','dgm','project_head') and is_on_project(new.project_id))) then
        raise exception 'you can raise requirements only for your own projects';
      end if;
      if new.status not in ('draft','pending_approval') and not has_role('project_head','admin') then
        raise exception 'new requirements start as draft or pending approval';
      end if;
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status
     and new.status in ('approved','rejected') then
    if auth.uid() is not null and not (has_role('admin') or (has_role('project_head') and is_on_project(new.project_id))) then
      raise exception 'only the Project Head of this project can approve or reject';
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

-- ---------- Commercial stages: Project Head of that project, or admin --
create or replace function guard_commercial_stage() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_project uuid;
begin
  if new.stage in ('rate_finalised','work_order')
     and (tg_op = 'INSERT' or old.stage is distinct from new.stage)
     and auth.uid() is not null then
    select project_id into v_project from requirements where id = new.requirement_id;
    if not (has_role('admin') or (has_role('project_head') and is_on_project(v_project))) then
      raise exception 'Rate finalisation and work orders need the Project Head of this project';
    end if;
  end if;
  return new;
end $$;

-- ---------- Site verification: own sites only ---------------------------
create or replace function apply_site_verification() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_project uuid;
begin
  if auth.uid() is not null then
    select r.project_id into v_project from mobilisations m join requirements r on r.id = m.requirement_id
     where m.id = new.mobilisation_id;
    if not (has_role('admin') or is_on_project(v_project)) then
      raise exception 'you can verify arrivals only on your own sites';
    end if;
  end if;
  new.verified_by := coalesce(auth.uid(), new.verified_by);
  perform set_config('app.via_site_verification', 'on', true);
  update mobilisations set stage = 'verified' where id = new.mobilisation_id and stage <> 'verified';
  perform set_config('app.via_site_verification', 'off', true);
  return new;
end $$;

-- ---------- Write policies: management becomes read-only ----------------
drop policy proj_write on projects;
create policy proj_write on projects for all
  using (org_id = (select current_org_id()) and (select has_role('admin')))
  with check (org_id = (select current_org_id()) and (select has_role('admin')));

drop policy pm_write on project_members;
create policy pm_write on project_members for all
  using ((select has_role('admin')) and exists (select 1 from projects p where p.id = project_id and p.org_id = (select current_org_id())))
  with check ((select has_role('admin')) and exists (select 1 from projects p where p.id = project_id and p.org_id = (select current_org_id())));

drop policy req_insert on requirements;
create policy req_insert on requirements for insert
  with check (org_id = (select current_org_id()) and (select has_role('site_engineer','dgm','project_head','admin')));
drop policy req_update on requirements;
create policy req_update on requirements for update
  using (org_id = (select current_org_id()) and (select has_role('site_engineer','dgm','project_head','admin')))
  with check (org_id = (select current_org_id()));

drop policy con_insert on contractors;
drop policy con_update on contractors;
create policy con_insert on contractors for insert with check (org_id = (select current_org_id()) and (select can_mobilise()));
create policy con_update on contractors for update using (org_id = (select current_org_id()) and (select can_mobilise())) with check (org_id = (select current_org_id()));

drop policy ct_write on contractor_trades;
create policy ct_write on contractor_trades for all
  using ((select can_mobilise()) and exists (select 1 from contractors c where c.id = contractor_id and c.org_id = (select current_org_id())))
  with check ((select can_mobilise()) and exists (select 1 from contractors c where c.id = contractor_id and c.org_id = (select current_org_id())));

drop policy imp_all on contractor_import_rows;
create policy imp_all on contractor_import_rows for all
  using (org_id = (select current_org_id()) and (select has_role('admin')))
  with check (org_id = (select current_org_id()) and (select has_role('admin')));

drop policy mob_insert on mobilisations;
drop policy mob_update on mobilisations;
create policy mob_insert on mobilisations for insert with check (org_id = (select current_org_id()) and (select can_mobilise()));
create policy mob_update on mobilisations for update
  using (org_id = (select current_org_id()) and (select can_mobilise() or has_role('site_engineer')))
  with check (org_id = (select current_org_id()));

drop policy call_insert on call_logs;
create policy call_insert on call_logs for insert with check (org_id = (select current_org_id()) and (select can_mobilise()));
