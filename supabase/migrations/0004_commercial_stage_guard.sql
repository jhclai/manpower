-- Commercial stages (rate finalised, work order) need a Project Head,
-- Management or Admin. Telecallers and the future AI caller cannot set them.
create or replace function guard_commercial_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage in ('rate_finalised','work_order')
     and (tg_op = 'INSERT' or old.stage is distinct from new.stage)
     and auth.uid() is not null
     and not has_role('project_head','management','admin') then
    raise exception 'Rate finalisation and work orders need a Project Head or Management';
  end if;
  return new;
end $$;
create trigger trg_mob_commercial before insert or update on mobilisations
  for each row execute function guard_commercial_stage();
