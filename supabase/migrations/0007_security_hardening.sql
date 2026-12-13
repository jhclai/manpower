-- 0007: fixes from the Supabase security advisor (13 Dec 2026)

-- 1. Fixed search_path on every function.
alter function is_ho() set search_path = public;
alter function can_mobilise() set search_path = public;
alter function haversine_km(numeric, numeric, numeric, numeric) set search_path = public;
alter function touch_updated_at() set search_path = public;

-- 2. Trigger functions are never called directly: nobody may execute them via /rpc.
--    (Triggers still fire; EXECUTE is only checked when a trigger is created.)
do $$ declare f text; begin
  foreach f in array array['enforce_org()','guard_requirement()','guard_mobilisation()','log_mobilisation_stage()',
                           'apply_site_verification()','apply_call_outcome()','write_audit()','guard_commercial_stage()',
                           'touch_updated_at()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- 3. Helpers used by row-level security and the matching function: signed-in users only.
do $$ declare f text; begin
  foreach f in array array['current_org_id()','current_app_role()','has_role(app_role[])','is_ho()','can_mobilise()',
                           'is_on_project(uuid)','haversine_km(numeric, numeric, numeric, numeric)','match_contractors(uuid, integer)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
