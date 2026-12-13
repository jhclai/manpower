-- DEMO ONLY: four test logins for the trial. Supabase-specific (writes auth.users / auth.identities).
-- Delete these users in Supabase Auth before real use.
do $$
declare
  u record;
begin
  for u in select * from (values
    ('d0000000-0000-0000-0000-000000000001'::uuid, 'site.engineer@example.com'),
    ('d0000000-0000-0000-0000-000000000002'::uuid, 'project.head@example.com'),
    ('d0000000-0000-0000-0000-000000000003'::uuid, 'telecaller@example.com'),
    ('d0000000-0000-0000-0000-000000000004'::uuid, 'management@example.com')
  ) v(id, email) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt('CHANGE_ME_DEMO_PASSWORD', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
    on conflict (id) do nothing;
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
    values (gen_random_uuid(), u.id, u.id::text,
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now())
    on conflict do nothing;
  end loop;
end $$;
