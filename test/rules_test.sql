\set ON_ERROR_STOP 0
-- ===== Setup as superuser (service) =====
insert into organisations(id,name) values ('00000000-0000-0000-0000-0000000000a1','Org A'),('00000000-0000-0000-0000-0000000000b1','Org B');
alter table auth.users disable trigger trg_auth_only_invited;
insert into auth.users(id) values
 ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002'),('10000000-0000-0000-0000-000000000003'),
 ('10000000-0000-0000-0000-000000000004'),('20000000-0000-0000-0000-000000000001');
alter table auth.users enable trigger trg_auth_only_invited;
insert into profiles(id,org_id,full_name,role) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Site Eng A','site_engineer'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','PH A','project_head'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','Caller A','telecaller'),
 ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-0000000000a1','Mgmt A','management'),
 ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000b1','Caller B','telecaller');
insert into projects(id,org_id,name,latitude,longitude) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Tower B',12.9010,80.2279);
insert into projects(id,org_id,name) values ('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','Other site');
update projects set project_head_id='10000000-0000-0000-0000-000000000002' where id='30000000-0000-0000-0000-000000000001';
insert into project_members values ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001');
insert into contractors(id,org_id,contact_name,phone_e164,city,latitude,longitude,skilled_strength,unskilled_strength,available_from) values
 ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Murugan','+919800000001','Chennai',13.0827,80.2707,14,8,'2026-12-18'),
 ('40000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','Venkata','+919800000002','Nellore',14.4426,79.9865,20,10,null),
 ('40000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','Painter X','+919800000003','Chennai',13.08,80.27,5,5,null),
 ('40000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-0000000000b1','OrgB contractor','+919800000001','Chennai',null,null,null,null,null);
insert into contractor_trades select '40000000-0000-0000-0000-000000000001', id, true from trades where code='alu_formwork';
insert into contractor_trades select '40000000-0000-0000-0000-000000000002', id, true from trades where code='shuttering';
insert into contractor_trades select '40000000-0000-0000-0000-000000000003', id, true from trades where code='painting';

create or replace function as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;
grant execute on function as_user(uuid) to authenticated;

set role authenticated;
\echo '--- T1 site engineer raises requirement (expect OK)'
select as_user('10000000-0000-0000-0000-000000000001');
insert into requirements(id,project_id,trade_id,skilled_count,unskilled_count,required_by)
 select '50000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',id,12,8,'2026-12-22' from trades where code='shuttering';
select status, raised_by is not null as has_raiser, org_id from requirements;
\echo '--- T2 site engineer tries to approve (expect ERROR)'
update requirements set status='approved' where id='50000000-0000-0000-0000-000000000001';
\echo '--- T3 site engineer sees contractors? (expect 0)'
select count(*) from contractors;
\echo '--- T4 project head rejects without reason (expect ERROR), then approves (OK)'
select as_user('10000000-0000-0000-0000-000000000002');
update requirements set status='rejected' where id='50000000-0000-0000-0000-000000000001';
update requirements set status='approved' where id='50000000-0000-0000-0000-000000000001';
select status, approved_by, approved_at is not null from requirements;
\echo '--- T5 telecaller org A sees 3 contractors, org B caller sees 1 and no requirements'
select as_user('10000000-0000-0000-0000-000000000003');
select count(*) a_contractors from contractors;
select as_user('20000000-0000-0000-0000-000000000001');
select count(*) b_contractors from contractors;
select count(*) b_requirements from requirements;
\echo '--- T6 org B caller writes into org A (expect ERROR)'
insert into contractors(org_id,contact_name) values ('00000000-0000-0000-0000-0000000000a1','sneaky');
\echo '--- T7 matching for requirement (expect Murugan, Venkata; no painter)'
select as_user('10000000-0000-0000-0000-000000000003');
select contact_name, score, reliability_pts rel, distance_pts dist, capacity_pts cap, availability_pts av, response_pts resp, distance_km, reason
 from match_contractors('50000000-0000-0000-0000-000000000001');
\echo '--- T8 telecaller adds to pipeline, logs interested call'
insert into mobilisations(id,requirement_id,contractor_id,committed_skilled,committed_unskilled)
 values ('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',10,6);
insert into call_logs(contractor_id,requirement_id,mobilisation_id,outcome,next_action,next_action_at)
 values ('40000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','interested','Arrange site visit',now()+interval '1 day');
select stage, next_action from mobilisations;
\echo '--- T9 telecaller sets Verified directly (expect ERROR); drops without reason (expect ERROR)'
update mobilisations set stage='verified' where id='60000000-0000-0000-0000-000000000001';
update mobilisations set stage='dropped' where id='60000000-0000-0000-0000-000000000001';
update mobilisations set stage='travel_confirmed' where id='60000000-0000-0000-0000-000000000001';
\echo '--- T10 telecaller tries site verification (expect ERROR); site engineer verifies 8+6 (OK)'
insert into site_verifications(mobilisation_id,reported_skilled,reported_unskilled,verified_by)
 values ('60000000-0000-0000-0000-000000000001',8,6,'10000000-0000-0000-0000-000000000003');
select as_user('10000000-0000-0000-0000-000000000001');
select count(*) se_sees_contractors_now from contractors;
insert into site_verifications(mobilisation_id,reported_skilled,reported_unskilled,verified_by)
 values ('60000000-0000-0000-0000-000000000001',8,6,'10000000-0000-0000-0000-000000000001');
select stage from mobilisations;
\echo '--- T11 progress views (required 20, committed 16, verified 14, shortfall 6)'
select required, committed, verified, shortfall from v_requirement_progress;
select name, open_requirements, required, committed, verified, shortfall from v_project_shortfall;
\echo '--- T12 timeline + audit visible to management'
select as_user('10000000-0000-0000-0000-000000000004');
select from_stage, to_stage from mobilisation_events order by id;
select table_name, action, count(*) from audit_log group by 1,2 order by 1,2;
\echo '--- T13 DNC outcome flags contractor'
select as_user('10000000-0000-0000-0000-000000000003');
insert into call_logs(contractor_id,outcome) values ('40000000-0000-0000-0000-000000000002','do_not_call');
select contact_name, do_not_call from contractors order by contact_name;
select contact_name from match_contractors('50000000-0000-0000-0000-000000000001');
\echo '--- T14 telecaller sets work order (expect ERROR); project head can'
select as_user('10000000-0000-0000-0000-000000000003');
insert into mobilisations(id,requirement_id,contractor_id) values ('60000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002');
update mobilisations set stage='work_order' where id='60000000-0000-0000-0000-000000000002';
select as_user('10000000-0000-0000-0000-000000000002');
update mobilisations set stage='work_order' where id='60000000-0000-0000-0000-000000000002';
select stage from mobilisations where id='60000000-0000-0000-0000-000000000002';
\echo '--- T15 matching refuses other org and site engineers (expect 0 rows each)'
select as_user('20000000-0000-0000-0000-000000000001');
select count(*) other_org from match_contractors('50000000-0000-0000-0000-000000000001');
select as_user('10000000-0000-0000-0000-000000000001');
select count(*) site_eng from match_contractors('50000000-0000-0000-0000-000000000001');
\echo '--- T16 management is read-only: approve (ERROR), add contractor (ERROR), sees dashboard (OK)'
select as_user('10000000-0000-0000-0000-000000000004');
insert into requirements(id,project_id,trade_id,skilled_count,required_by) select '50000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-000000000001',id,1,'2026-12-30' from trades where code='painting';
insert into contractors(contact_name) values ('mgmt add');
select name, shortfall from v_project_shortfall order by name;
\echo '--- T17 site engineer raises for a project they are not on (expect ERROR)'
select as_user('10000000-0000-0000-0000-000000000001');
insert into requirements(project_id,trade_id,skilled_count,required_by) select '30000000-0000-0000-0000-000000000002',id,1,'2026-12-30' from trades where code='painting';
\echo '--- T18 project head approves a requirement on another project (expect ERROR)'
reset role;
select set_config('request.jwt.claim.sub','',false);
insert into requirements(id,org_id,project_id,trade_id,skilled_count,required_by,raised_by) select '50000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','30000000-0000-0000-0000-000000000002',id,1,'2026-12-30','10000000-0000-0000-0000-000000000001' from trades where code='painting';
set role authenticated;
select as_user('10000000-0000-0000-0000-000000000002');
update requirements set status='approved' where id='50000000-0000-0000-0000-000000000003';
\echo '--- T19 invite-only sign-up: uninvited refused, invited gets profile + projects'
reset role;
select set_config('request.jwt.claim.sub','',false);
insert into auth.users(id,email) values ('70000000-0000-0000-0000-000000000001','stranger@x.com');
insert into invitations(org_id,email,full_name,role,project_ids) values ('00000000-0000-0000-0000-0000000000a1','New.Eng@X.com','New Eng','site_engineer','{30000000-0000-0000-0000-000000000001}');
insert into auth.users(id,email) values ('70000000-0000-0000-0000-000000000002','new.eng@x.com');
select p.full_name, p.role, (select count(*) from project_members where user_id=p.id) projects, (select accepted_at is not null from invitations) accepted from profiles p where p.id='70000000-0000-0000-0000-000000000002';
