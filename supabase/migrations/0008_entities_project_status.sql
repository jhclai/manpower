-- 0008: group projects by legal entity and city; simple project status.
-- The owner asked for three statuses only: Mobilization, Ongoing, Completed.

create type project_status as enum ('mobilization','ongoing','completed');

create table entities (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organisations(id),
  code       text not null,            -- e.g. JHCL, JHLLP
  name       text,                     -- full legal name, when known
  created_at timestamptz not null default now(),
  unique (org_id, code)
);
alter table entities enable row level security;
create policy ent_read  on entities for select using (org_id = (select current_org_id()));
create policy ent_write on entities for all
  using (org_id = (select current_org_id()) and (select has_role('admin')))
  with check (org_id = (select current_org_id()) and (select has_role('admin')));
grant select, insert, update, delete on entities to authenticated;
create trigger trg_entities_org before insert or update on entities for each row execute function enforce_org();

alter table projects add column entity_id uuid references entities(id);
alter table projects add column status project_status not null default 'ongoing';
create index on projects(org_id, entity_id, city, name);

-- Requirements can only be raised on projects that are mobilising or ongoing.
create or replace function guard_requirement_project() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and exists (select 1 from projects where id = new.project_id and status = 'completed') then
    raise exception 'this project is marked Completed';
  end if;
  return new;
end $$;
create trigger trg_req_project before insert on requirements for each row execute function guard_requirement_project();
revoke execute on function guard_requirement_project() from public, anon, authenticated;

-- Dashboard view gains entity, city and status for grouping and sorting.
drop view v_project_shortfall;
create view v_project_shortfall with (security_invoker = true) as
select p.id as project_id, p.org_id, p.name, p.city, p.status, e.code as entity,
       count(v.requirement_id) filter (where v.status in ('approved','partially_filled')) as open_requirements,
       coalesce(sum(v.required)  filter (where v.status in ('approved','partially_filled')), 0) as required,
       coalesce(sum(v.committed) filter (where v.status in ('approved','partially_filled')), 0) as committed,
       coalesce(sum(v.verified)  filter (where v.status in ('approved','partially_filled')), 0) as verified,
       coalesce(sum(v.shortfall) filter (where v.status in ('approved','partially_filled')), 0) as shortfall
from projects p
left join entities e on e.id = p.entity_id
left join v_requirement_progress v on v.project_id = p.id
group by p.id, e.code;
grant select on v_project_shortfall to authenticated;
