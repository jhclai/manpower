\timing on
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
\echo 'Q1 matching (telecaller)'
select count(*) from match_contractors((select id from requirements where status='approved' limit 1), 30);
\echo 'Q2 contractor list page (telecaller, 50 rows)'
select id, contact_name, phone_e164 from contractors order by created_at desc limit 50;
\echo 'Q3 call queue: follow-ups due'
select id from mobilisations where stage not in ('verified','dropped') and next_action_at <= now() order by next_action_at limit 50;
\echo 'Q4 requirement progress (all)'
select count(*) from v_requirement_progress;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000004',false);
\echo 'Q5 dashboard project shortfall (management)'
select * from v_project_shortfall order by shortfall desc;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
\echo 'Q6 site engineer contractor visibility'
select count(*) from contractors;
