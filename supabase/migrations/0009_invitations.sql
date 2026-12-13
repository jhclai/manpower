-- 0009: invite-only sign-up without any secret key in the app.
-- The admin adds an invitation; only invited emails can create a login.
-- On first sign-in the profile and project access are created automatically.

create table invitations (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id),
  email       text not null,
  full_name   text not null,
  role        app_role not null,
  phone       text,
  project_ids uuid[] not null default '{}',
  invited_by  uuid references profiles(id),
  accepted_at timestamptz,
  created_at  timestamptz not null default now()
);
create unique index invitations_email_uq on invitations (lower(email));
alter table invitations enable row level security;
create policy inv_admin on invitations for all
  using (org_id = (select current_org_id()) and (select has_role('admin')))
  with check (org_id = (select current_org_id()) and (select has_role('admin')));
grant select, insert, update, delete on invitations to authenticated;
create trigger trg_invitations_org before insert or update on invitations for each row execute function enforce_org();
create trigger trg_invitations_audit after insert or update or delete on invitations for each row execute function write_audit();

-- Refuse sign-up for emails that were not invited.
create or replace function auth_only_invited() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.invitations where lower(email) = lower(new.email)) then
    raise exception 'This email has not been invited. Ask your admin.';
  end if;
  return new;
end $$;

-- Create profile and project access from the invitation.
create or replace function auth_accept_invitation() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where lower(email) = lower(new.email);
  if found then
    insert into public.profiles (id, org_id, full_name, role, phone)
    values (new.id, inv.org_id, inv.full_name, inv.role, inv.phone)
    on conflict (id) do nothing;
    insert into public.project_members (project_id, user_id)
    select p.id, new.id from public.projects p where p.id = any(inv.project_ids) and p.org_id = inv.org_id
    on conflict do nothing;
    update public.invitations set accepted_at = now() where id = inv.id;
  end if;
  return new;
end $$;

revoke execute on function auth_only_invited() from public, anon, authenticated;
revoke execute on function auth_accept_invitation() from public, anon, authenticated;

create trigger trg_auth_only_invited before insert on auth.users for each row execute function auth_only_invited();
create trigger trg_auth_accept_invitation after insert on auth.users for each row execute function auth_accept_invitation();

-- Admins see every user's email (emails live in auth.users, which the browser cannot read).
create or replace function admin_user_emails() returns table (id uuid, email text, last_sign_in_at timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id, u.email::text, u.last_sign_in_at from auth.users u join public.profiles p on p.id = u.id
  where p.org_id = current_org_id() and has_role('admin')
$$;
revoke execute on function admin_user_emails() from public, anon;
grant execute on function admin_user_emails() to authenticated;
