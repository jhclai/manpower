-- DEMO ONLY: profiles, one pilot project and synthetic contractors (numbers +91 70000 000xx are fake).
insert into profiles (id, org_id, full_name, role) values
 ('d0000000-0000-0000-0000-000000000001','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Site Engineer','site_engineer'),
 ('d0000000-0000-0000-0000-000000000002','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Project Head','project_head'),
 ('d0000000-0000-0000-0000-000000000003','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Telecaller','telecaller'),
 ('d0000000-0000-0000-0000-000000000004','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Management','management')
on conflict (id) do nothing;

insert into projects (id, org_id, name, code, city, state, latitude, longitude, project_head_id) values
 ('d1000000-0000-0000-0000-000000000001','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Project, Chennai','DEMO-1','Chennai','Tamil Nadu',12.901,80.228,'d0000000-0000-0000-0000-000000000002')
on conflict (id) do nothing;
insert into project_members (project_id, user_id) values
 ('d1000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001'),
 ('d1000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002')
on conflict do nothing;

insert into contractors (id, org_id, contact_name, firm_name, phone_e164, city, latitude, longitude, languages, preferred_language,
                         skilled_strength, unskilled_strength, available_from, source, notes) values
 ('d2000000-0000-0000-0000-000000000001','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Murugan','Demo Shuttering Works','+917000000001','Chennai',13.08,80.27,'{ta}','ta',14,8,current_date+5,'demo','Demo record'),
 ('d2000000-0000-0000-0000-000000000002','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Venkata','Demo Formwork Gang','+917000000002','Nellore',14.44,79.99,'{te,hi}','te',20,10,null,'demo','Demo record'),
 ('d2000000-0000-0000-0000-000000000003','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Raju','Demo Aluminium Formwork','+917000000003','Bengaluru',12.97,77.59,'{te,kn}','te',10,4,current_date+20,'demo','Demo record'),
 ('d2000000-0000-0000-0000-000000000004','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Lakshmi','Demo Bar Benders','+917000000004','Chennai',13.05,80.21,'{ta}','ta',8,4,current_date+2,'demo','Demo record'),
 ('d2000000-0000-0000-0000-000000000005','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','Demo Om Sai','Demo Helpers Supply','+917000000005',null,null,null,'{hi}','hi',null,25,null,'demo','Demo record')
on conflict do nothing;
insert into contractor_trades (contractor_id, trade_id, is_primary)
select v.c::uuid, t.id, true from (values
 ('d2000000-0000-0000-0000-000000000001','shuttering'),('d2000000-0000-0000-0000-000000000002','shuttering'),
 ('d2000000-0000-0000-0000-000000000003','alu_formwork'),('d2000000-0000-0000-0000-000000000004','bar_bending'),
 ('d2000000-0000-0000-0000-000000000005','helpers')) v(c, code) join trades t on t.code = v.code
on conflict do nothing;

insert into requirements (id, org_id, project_id, trade_id, skilled_count, unskilled_count, required_by, priority, scope_note, status, raised_by, approved_by, approved_at)
select 'd3000000-0000-0000-0000-000000000001','6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001','d1000000-0000-0000-0000-000000000001', t.id,
       12, 8, current_date + 9, 1, 'Demo: 4th floor slab', 'approved',
       'd0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002', now()
from trades t where t.code = 'shuttering'
on conflict (id) do nothing;
