-- Phase 0 RLS and tenancy tests. Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(51);

-- ---------------------------------------------------------------------
-- Fixtures: two owners, one staff, one outsider; two businesses.
-- ---------------------------------------------------------------------
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'owner.a@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'owner.b@test.local', 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', 'staff.a@test.local', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-4444-444444444444', 'outsider@test.local', 'authenticated', 'authenticated');

create or replace function pg_temp.login(p_id uuid, p_email text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims',
           json_build_object('sub', p_id, 'email', p_email, 'role', 'authenticated')::text, true);
$$;
create or replace function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'anon', true),
         set_config('request.jwt.claims', '{"role":"anon"}', true);
$$;

-- Every public table has RLS enabled.
select ok(
  (select bool_and(relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'),
  'RLS is enabled on every public table'
);

select ok(exists (select 1 from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'profile is created automatically for a new auth user');

-- Owner A creates business A; owner B creates business B.
select pg_temp.login('11111111-1111-1111-1111-111111111111', 'owner.a@test.local');
create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated, anon;

insert into ids values ('a', public.create_business('Biz A', 'biz-a', 'food', '+6737000001'));
select ok((select id from ids where name = 'a') is not null, 'owner A can create a business');
select is((select role::text from business_members where user_id = auth.uid()), 'owner',
  'creator becomes owner');
select is((select count(*)::int from audit_log where action = 'business.created'), 1,
  'business creation is audited');

select pg_temp.login('22222222-2222-2222-2222-222222222222', 'owner.b@test.local');
insert into ids values ('b', public.create_business('Biz B', 'biz-b', 'cafe', '+6737000002', 'SGD',
  'Asia/Brunei', null, '{}'::jsonb, false));

-- Duplicate slug is rejected.
select throws_ok(
  $$ select public.create_business('Copy', 'biz-a', 'food', '+6737000003') $$,
  '23505', null, 'duplicate slug is rejected'
);
-- Invalid number / timezone rejected by constraints.
select throws_ok(
  $$ select public.create_business('Bad', 'bad-number', 'food', '7123456') $$,
  '23514', null, 'non-E.164 WhatsApp number is rejected'
);
select throws_ok(
  $$ select public.create_business('Bad', 'bad-tz', 'food', '+6737000004', 'BND', 'Mars/Base') $$,
  '23514', null, 'invalid time zone is rejected'
);

-- ---------------------------------------------------------------------
-- Cross-business isolation
-- ---------------------------------------------------------------------
select is((select count(*)::int from businesses), 1, 'owner B sees only their own business');
select is((select name from businesses), 'Biz B', 'owner B sees Biz B');
select is((select count(*)::int from business_members where business_id = (select id from ids where name = 'a')),
  0, 'owner B cannot see members of business A');
select is((select count(*)::int from audit_log where business_id = (select id from ids where name = 'a')),
  0, 'owner B cannot read audit log of business A');

update businesses set name = 'Hacked' where id = (select id from ids where name = 'a');
select pg_temp.login('11111111-1111-1111-1111-111111111111', 'owner.a@test.local');
select is((select name from businesses where id = (select id from ids where name = 'a')), 'Biz A',
  'owner B cannot update business A');

select pg_temp.login('22222222-2222-2222-2222-222222222222', 'owner.b@test.local');
select throws_ok(
  $$ select public.create_invite((select id from ids where name = 'a'), 'x@test.local') $$,
  '42501', null, 'owner B cannot invite into business A'
);
select throws_ok(
  $$ select public.remove_member((select id from ids where name = 'a'), '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'owner B cannot remove members of business A'
);
select is((select count(*)::int from public.list_team((select id from ids where name = 'a'))), 0,
  'owner B cannot list team of business A');
select throws_ok(
  $$ insert into business_members (business_id, user_id, role)
     values ((select id from ids where name = 'a'), auth.uid(), 'owner') $$,
  '42501', null, 'cannot insert yourself into another business'
);
select throws_ok(
  $$ insert into businesses (name, slug, category, whatsapp_number) values ('X', 'direct-x', 'food', '+6737000009') $$,
  '42501', null, 'cannot insert businesses directly (must use create_business)'
);

-- ---------------------------------------------------------------------
-- Invites: create, accept, wrong email, staff limits
-- ---------------------------------------------------------------------
select pg_temp.login('11111111-1111-1111-1111-111111111111', 'owner.a@test.local');
create temp table tokens (name text primary key, token text) on commit drop;
grant all on tokens to authenticated, anon;
insert into tokens values ('staff', public.create_invite((select id from ids where name = 'a'), 'Staff.A@test.local'));
insert into tokens values ('other', public.create_invite((select id from ids where name = 'a'), 'someone.else@test.local'));

select is((select count(*)::int from business_invites where accepted_at is null and revoked_at is null), 2,
  'owner sees pending invites');
select throws_ok(
  $$ select token_hash from business_invites $$,
  '42501', null, 'token hashes are not readable'
);
select is((select email from business_invites where email like 'staff%'), 'staff.a@test.local',
  'invite email is stored lowercase');

-- Outsider tries the staff token: wrong email.
select pg_temp.login('44444444-4444-4444-4444-444444444444', 'outsider@test.local');
select throws_ok(
  $$ select public.accept_invite((select token from tokens where name = 'staff')) $$,
  '42501', null, 'an invite cannot be accepted by a different email'
);
select is((select count(*)::int from business_invites), 0, 'outsider cannot see invites');

-- Staff accepts.
select pg_temp.login('33333333-3333-3333-3333-333333333333', 'staff.a@test.local');
select is((select status from public.get_invite((select token from tokens where name = 'staff'))), 'pending',
  'invite status is pending before accept');
select is(public.accept_invite((select token from tokens where name = 'staff')), (select id from ids where name = 'a'),
  'staff accepts invite and joins business A');
select throws_ok(
  $$ select public.accept_invite((select token from tokens where name = 'staff')) $$,
  'P0001', null, 'an invite cannot be used twice'
);
select is((select role::text from business_members where user_id = auth.uid()), 'staff', 'joined as staff');
select is((select count(*)::int from businesses), 1, 'staff sees business A');
select is((select count(*)::int from public.list_team((select id from ids where name = 'a'))), 2,
  'staff sees the team');
select is((select count(*)::int from profiles), 2, 'staff sees teammate profiles');

-- Staff limits.
update businesses set name = 'Staff Edit' where id = (select id from ids where name = 'a');
select is((select name from businesses), 'Biz A', 'staff cannot update business settings');
select throws_ok(
  $$ select public.create_invite((select id from ids where name = 'a'), 'x@test.local') $$,
  '42501', null, 'staff cannot invite'
);
select is((select count(*)::int from business_invites), 0, 'staff cannot see invites');
select is((select count(*)::int from audit_log), 0, 'staff cannot read the audit log');
select throws_ok(
  $$ select public.remove_member((select id from ids where name = 'a'), '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'staff cannot remove members'
);

-- Owner of B cannot see staff A's profile.
select pg_temp.login('22222222-2222-2222-2222-222222222222', 'owner.b@test.local');
select is((select count(*)::int from profiles where id = '33333333-3333-3333-3333-333333333333'), 0,
  'users outside the business cannot see profiles');

-- ---------------------------------------------------------------------
-- Owner updates, audit, removal
-- ---------------------------------------------------------------------
select pg_temp.login('11111111-1111-1111-1111-111111111111', 'owner.a@test.local');
update businesses set name = 'Biz A Renamed' where id = (select id from ids where name = 'a');
select is((select name from businesses), 'Biz A Renamed', 'owner can update business');
select ok(exists (select 1 from audit_log where action = 'business.updated'
  and metadata -> 'fields' ? 'name'), 'business update is audited with changed fields');
select throws_ok(
  $$ update businesses set created_by = auth.uid() $$,
  '42501', null, 'protected columns cannot be updated'
);
select throws_ok(
  $$ select public.remove_member((select id from ids where name = 'a'), auth.uid()) $$,
  'P0001', null, 'the owner cannot be removed (last owner is safe)'
);
select lives_ok(
  $$ select public.remove_member((select id from ids where name = 'a'), '33333333-3333-3333-3333-333333333333') $$,
  'owner can remove staff'
);
select is((select count(*)::int from audit_log where action in ('member.invited', 'member.joined', 'member.removed')), 4,
  'invite, join and removal are audited');

-- Audit log is append-only.
select throws_ok($$ update audit_log set action = 'tamper.ed' $$, '42501', null, 'audit log cannot be updated');
select throws_ok($$ delete from audit_log $$, '42501', null, 'audit log cannot be deleted');

-- ---------------------------------------------------------------------
-- Logo storage: owners write only into their own business folder
-- ---------------------------------------------------------------------
select pg_temp.login('11111111-1111-1111-1111-111111111111', 'owner.a@test.local');
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, owner_id) values ('logos', '%s/logo-1.webp', auth.uid()::text) $$,
    (select id from ids where name = 'a')),
  'owner A can upload a logo into business A folder'
);
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name, owner_id) values ('logos', '%s/logo-2.webp', auth.uid()::text) $$,
    (select id from ids where name = 'b')),
  '42501', null, 'owner A cannot upload into business B folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('logos', 'not-a-uuid/logo.webp') $$,
  '42501', null, 'uploads outside a business folder are rejected'
);

-- ---------------------------------------------------------------------
-- Anonymous visitors
-- ---------------------------------------------------------------------
select pg_temp.logout();
select throws_ok($$ select * from businesses $$, '42501', null, 'anon cannot read businesses table');
select throws_ok($$ select * from business_members $$, '42501', null, 'anon cannot read members');
select is((select count(*)::int from public_businesses where slug = 'biz-a'), 1,
  'anon can read a public business through public_businesses');
select is((select count(*)::int from public_businesses where slug = 'biz-b'), 0,
  'anon cannot see a non-public business');

select * from finish();
rollback;
