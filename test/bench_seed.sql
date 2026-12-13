-- Realistic-volume data for performance checks: 1 org, 10 projects, 12,000 contractors,
-- 600 requirements, 6,000 pipeline rows, 60,000 call logs, 2,000 verifications.
insert into organisations(id,name) values ('00000000-0000-0000-0000-0000000000a1','Org A'),('00000000-0000-0000-0000-0000000000b1','Org B');
alter table auth.users disable trigger trg_auth_only_invited;
insert into auth.users(id) values ('10000000-0000-0000-0000-000000000003'),('10000000-0000-0000-0000-000000000004'),('10000000-0000-0000-0000-000000000001');
insert into profiles(id,org_id,full_name,role) values
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','Caller','telecaller'),
 ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-0000000000a1','Mgmt','management'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Site','site_engineer');
insert into projects(org_id,name,latitude,longitude)
 select '00000000-0000-0000-0000-0000000000a1','Project '||g, 12.8+random()*0.4, 80.0+random()*0.3 from generate_series(1,10) g;
insert into project_members select id,'10000000-0000-0000-0000-000000000001' from projects limit 3;
insert into contractors(org_id,contact_name,phone_e164,city,latitude,longitude,skilled_strength,unskilled_strength,available_from)
 select case when g%10=0 then '00000000-0000-0000-0000-0000000000b1'::uuid else '00000000-0000-0000-0000-0000000000a1'::uuid end,
   'Contractor '||g, '+91'||(7000000000+g), 'City', 10+random()*6, 76+random()*5,
   (random()*30)::int, (random()*20)::int, current_date + (random()*30)::int
 from generate_series(1,12000) g;
insert into contractor_trades select c.id, t.id, true from contractors c
 join lateral (select id from trades where parent_id is null order by random()+ (c.id is null)::int limit 1) t on true;
insert into contractor_trades select c.id, t.id, false from contractors c
 join lateral (select id from trades order by random()+(c.id is null)::int limit 1) t on true on conflict do nothing;
insert into requirements(org_id,project_id,trade_id,skilled_count,unskilled_count,required_by,status,raised_by)
 select p.org_id, p.id, (select id from trades where parent_id is null order by random()+(g*0) limit 1),
   1+(random()*20)::int, (random()*10)::int, current_date+(random()*20)::int,
   (array['approved','approved','pending_approval','filled'])[1+(g%4)]::requirement_status, '10000000-0000-0000-0000-000000000001'
 from generate_series(1,600) g cross join lateral (select * from projects order by random()+(g*0) limit 1) p;
insert into mobilisations(org_id,requirement_id,contractor_id,stage,committed_skilled,committed_unskilled,next_action,next_action_at,drop_reason)
 select r.org_id, r.id, c.id,
   (array['identified','contacted','interested','travel_confirmed','mobilised','dropped'])[1+(random()*5)::int]::mobilisation_stage,
   (random()*15)::int,(random()*8)::int,'Call back', now() + (random()*4-2) * interval '1 day', 'rate'
 from requirements r cross join lateral (select id from contractors where org_id=r.org_id order by random()+(r.skilled_count*0) limit 10) c
 on conflict do nothing;
insert into call_logs(org_id,contractor_id,requirement_id,mobilisation_id,outcome,created_at)
 select m.org_id, m.contractor_id, m.requirement_id, m.id,
   (enum_range(null::call_outcome))[1+(random()*12)::int], now() - random() * interval '120 days'
 from mobilisations m cross join generate_series(1,10);
set app.via_site_verification = 'on';
insert into site_verifications(org_id,mobilisation_id,reported_skilled,reported_unskilled,verified_by,verified_on)
 select org_id,id,(random()*12)::int,(random()*6)::int,'10000000-0000-0000-0000-000000000001', current_date-(random()*20)::int
 from mobilisations where stage in ('mobilised') limit 2000;
analyze;
