-- Phase 2: pickup slots, pre-orders, appointments, reminders, prep summary.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Prove results do not depend on the session/device time zone.
set local timezone = 'America/Los_Angeles';

select plan(62);

insert into auth.users (id, email, aud, role) values
  ('b1111111-1111-1111-1111-111111111111', 'p2.owner@test.local', 'authenticated', 'authenticated'),
  ('b2222222-2222-2222-2222-222222222222', 'p2.staff@test.local', 'authenticated', 'authenticated'),
  ('b3333333-3333-3333-3333-333333333333', 'p2.other@test.local', 'authenticated', 'authenticated');
update profiles set full_name = 'Owner Aminah' where id = 'b1111111-1111-1111-1111-111111111111';
update profiles set full_name = 'Staff Bakar' where id = 'b2222222-2222-2222-2222-222222222222';

create or replace function pg_temp.login(p_id uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
create or replace function pg_temp.anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '{"role":"anon"}', true);
$$;
create or replace function pg_temp.admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

create temp table ids (name text primary key, id uuid) on commit drop;
create temp table vals (name text primary key, v jsonb) on commit drop;
grant all on ids, vals to authenticated, anon;

-- D = three days from today in Brunei; D5 = five days (blackout).
create or replace function pg_temp.d(p_offset int default 3) returns date language sql as $$
  select ((now() at time zone 'Asia/Brunei')::date + p_offset);
$$;
create or replace function pg_temp.at(p_time text, p_offset int default 3) returns timestamptz language sql as $$
  select public.local_ts(pg_temp.d(p_offset), p_time::time, 'Asia/Brunei');
$$;

select pg_temp.login('b1111111-1111-1111-1111-111111111111');
insert into ids values ('biz', public.create_business('Slot Shop', 'slot-shop', 'barber_salon', '+6737333333'));
insert into ids values ('other', (select null::uuid));

select pg_temp.admin();
insert into business_members (business_id, user_id, role)
values ((select id from ids where name = 'biz'), 'b2222222-2222-2222-2222-222222222222', 'staff');
update businesses set mode = 'both', opening_hours = (
  select jsonb_object_agg(d, '[{"open":"00:00","close":"12:00"},{"open":"12:00","close":"00:00"}]'::jsonb)
  from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d)
where slug = 'slot-shop';
insert into categories (business_id, name) values ((select id from ids where name = 'biz'), 'Food');
with x as (
  insert into products (business_id, name, price_cents) values ((select id from ids where name = 'biz'), 'Nasi Katok', 150)
  returning id)
insert into ids select 'katok', id from x;

-- Slots: every day 11:00-13:00, 30 min, 2 orders per slot, 30 min lead.
select pg_temp.login('b1111111-1111-1111-1111-111111111111');
insert into slot_rules (business_id, weekday, start_time, end_time, slot_minutes, max_orders_per_slot, lead_minutes)
select (select id from ids where name = 'biz'), wd, '11:00', '13:00', 30, 2, 30 from generate_series(1, 7) wd;
insert into blackout_dates (business_id, date, reason)
values ((select id from ids where name = 'biz'), pg_temp.d(5), 'Hari Raya');

select pg_temp.login('b2222222-2222-2222-2222-222222222222');
select throws_ok(
  $$ insert into slot_rules (business_id, weekday, start_time, end_time) values ((select id from ids where name = 'biz'), 1, '09:00', '10:00') $$,
  '42501', null, 'staff cannot change slot rules'
);

-- ---------------------------------------------------------------------
-- Pickup slots (anonymous)
-- ---------------------------------------------------------------------
select pg_temp.anon();
select is(jsonb_array_length(public.get_pickup_slots('slot-shop', pg_temp.d(), 1)), 4, 'four 30-minute slots between 11:00 and 13:00');
select is((public.get_pickup_slots('slot-shop', pg_temp.d(), 1) -> 0 ->> 'start')::timestamptz, pg_temp.at('11:00'),
  'first slot is 11:00 Brunei time even when the session is in Los Angeles');
select is(jsonb_array_length(public.get_pickup_slots('slot-shop', pg_temp.d(5), 1)), 0, 'no slots on a blackout date');
select ok(not exists (
  select 1 from jsonb_array_elements(public.get_pickup_slots('slot-shop', pg_temp.d(0), 1)) s
  where (s ->> 'start')::timestamptz < now() + interval '30 minutes'), 'slots inside the lead time are not offered');

create or replace function pg_temp.preorder(p_slot timestamptz, p_phone text) returns jsonb language sql as $$
  select public.place_order('slot-shop', jsonb_build_object('customer_name', 'Ali', 'customer_phone', p_phone,
    'fulfilment', 'pickup', 'scheduled_for', p_slot,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from ids where name = 'katok'), 'quantity', 3))));
$$;

insert into vals values ('po1', pg_temp.preorder(pg_temp.at('11:00'), '+6738200001'));
insert into vals values ('po2', pg_temp.preorder(pg_temp.at('11:00'), '+6738200002'));
select is((select (v ->> 'scheduled_for')::timestamptz from vals where name = 'po1'), pg_temp.at('11:00'),
  'pre-order is saved for the chosen slot');
select throws_like($$ select pg_temp.preorder(pg_temp.at('11:00'), '+6738200003') $$, 'slot_full',
  'slot capacity (2) is enforced');
select is((public.get_pickup_slots('slot-shop', pg_temp.d(), 1) -> 0 ->> 'start')::timestamptz, pg_temp.at('11:30'),
  'a full slot is no longer offered');
select throws_like($$ select pg_temp.preorder(pg_temp.at('11:10'), '+6738200004') $$, 'slot_unavailable',
  'a time that is not a slot is rejected');
select throws_like($$ select pg_temp.preorder(pg_temp.at('11:00', 5), '+6738200005') $$, 'slot_unavailable',
  'pre-orders on a blackout date are rejected');
select throws_like($$ select pg_temp.preorder(pg_temp.at('11:00', 60), '+6738200006') $$, 'slot_unavailable',
  'pre-orders beyond the booking horizon are rejected');

-- Cutoff: orders for a day close at 00:00 the day before.
select pg_temp.admin();
update slot_rules set cutoff_time = '00:00', cutoff_days_before = 1;
select pg_temp.anon();
select is(jsonb_array_length(public.get_pickup_slots('slot-shop', pg_temp.d(1), 1)), 0,
  'cutoff: tomorrow is closed once midnight tonight has passed');
select throws_like($$ select pg_temp.preorder(pg_temp.at('12:00', 1), '+6738200007') $$, 'slot_unavailable',
  'cutoff is enforced at checkout');
select ok(jsonb_array_length(public.get_pickup_slots('slot-shop', pg_temp.d(3), 1)) > 0,
  'cutoff does not affect days further ahead');
select pg_temp.admin();
update slot_rules set cutoff_time = null;

-- ASAP switch.
update businesses set allow_asap = false where slug = 'slot-shop';
select pg_temp.anon();
select throws_like(
  $$ select public.place_order('slot-shop', jsonb_build_object('customer_name', 'Ali', 'customer_phone', '+6738200008',
     'fulfilment', 'pickup', 'items', jsonb_build_array(jsonb_build_object('product_id', (select id from ids where name = 'katok'), 'quantity', 1)))) $$,
  'asap_disabled', 'order-now can be switched off');
select pg_temp.admin();
update businesses set allow_asap = true where slug = 'slot-shop';

-- Pre-order data on the order row and its reminder.
select is((select order_date from orders where token = (select v ->> 'token' from vals where name = 'po1')), pg_temp.d(),
  'order_date is the pickup day');
select is((select send_at from scheduled_messages m join orders o on o.id = m.order_id
  where o.token = (select v ->> 'token' from vals where name = 'po1') and m.template_key = 'preorder_reminder'),
  pg_temp.at('10:00'), 'pickup reminder is queued 1 hour before the slot');

-- ---------------------------------------------------------------------
-- Appointments
-- ---------------------------------------------------------------------
select pg_temp.login('b1111111-1111-1111-1111-111111111111');
with x as (
  insert into services (business_id, name, duration_minutes, buffer_minutes, price_cents)
  values ((select id from ids where name = 'biz'), 'Haircut', 30, 10, 800) returning id)
insert into ids select 'haircut', id from x;
-- Owner works every day 09:00-17:00.
insert into staff_availability (business_id, user_id, weekday, start_time, end_time)
select (select id from ids where name = 'biz'), 'b1111111-1111-1111-1111-111111111111', wd, '09:00', '17:00'
from generate_series(1, 7) wd;

select pg_temp.login('b2222222-2222-2222-2222-222222222222');
select lives_ok(
  $$ insert into staff_availability (business_id, user_id, weekday, start_time, end_time)
     select (select id from ids where name = 'biz'), 'b2222222-2222-2222-2222-222222222222', wd, '09:00', '17:00'
     from generate_series(1, 7) wd $$,
  'staff can set their own working hours');
select throws_ok(
  $$ insert into staff_availability (business_id, user_id, weekday, start_time, end_time)
     values ((select id from ids where name = 'biz'), 'b1111111-1111-1111-1111-111111111111', 1, '18:00', '19:00') $$,
  '42501', null, 'staff cannot change someone else''s hours');
select throws_ok(
  $$ insert into services (business_id, name, duration_minutes) values ((select id from ids where name = 'biz'), 'X', 10) $$,
  '42501', null, 'staff cannot create services');

select pg_temp.anon();
select is(jsonb_array_length(public.get_booking_options('slot-shop') -> 'staff'), 2, 'both members with hours are bookable');
select is(public.get_booking_options('slot-shop') -> 'staff' -> 0 ->> 'name', 'Owner', 'public staff name is the first name only');
select is((public.get_booking_slots('slot-shop', (select id from ids where name = 'haircut'), pg_temp.d()) -> 0 ->> 'start')::timestamptz,
  pg_temp.at('09:00'), 'first appointment time is 09:00 Brunei time');
select is((select (s ->> 'start')::timestamptz from jsonb_array_elements(
  public.get_booking_slots('slot-shop', (select id from ids where name = 'haircut'), pg_temp.d())) s
  order by (s ->> 'start')::timestamptz desc limit 1), pg_temp.at('16:30'),
  'last start time leaves room for the 30-minute service before 17:00');

create or replace function pg_temp.book(p_time text, p_member uuid default null, p_phone text default '+6738300001')
returns jsonb language sql as $$
  select public.create_booking('slot-shop', jsonb_build_object('service_id', (select id from ids where name = 'haircut'),
    'member_id', p_member, 'start_at', pg_temp.at(p_time), 'customer_name', 'Siti', 'customer_phone', p_phone));
$$;

insert into vals values ('b1', pg_temp.book('10:00', 'b2222222-2222-2222-2222-222222222222'));
select is((select v ->> 'booking_no' from vals where name = 'b1'), 'SS-B0001', 'booking number uses the business prefix');
select is((select v ->> 'status' from vals where name = 'b1'), 'pending', 'new online bookings are pending');
select is((select v ->> 'member_name' from vals where name = 'b1'), 'Staff', 'booking shows the member first name');
select throws_like($$ select pg_temp.book('10:00', 'b2222222-2222-2222-2222-222222222222', '+6738300002') $$,
  'slot_taken', 'same member, same time is rejected');
select throws_like($$ select pg_temp.book('10:30', 'b2222222-2222-2222-2222-222222222222', '+6738300003') $$,
  'slot_taken', 'buffer time after a booking is protected (10:00-10:30 + 10 min)');
insert into vals values ('b2', pg_temp.book('10:45', 'b2222222-2222-2222-2222-222222222222', '+6738300004'));
select is((select v ->> 'booking_no' from vals where name = 'b2'), 'SS-B0002',
  'back-to-back after the buffer is allowed; failed attempts used no numbers');
insert into vals values ('b3', pg_temp.book('10:00', null, '+6738300005'));
select is((select v ->> 'member_name' from vals where name = 'b3'), 'Owner', '"Anyone available" picks the free member');
select throws_like($$ select pg_temp.book('10:00', null, '+6738300006') $$, 'slot_taken',
  'no one free at 10:00 any more');
select ok(not exists (select 1 from jsonb_array_elements(public.get_booking_slots('slot-shop',
  (select id from ids where name = 'haircut'), pg_temp.d())) s where (s ->> 'start')::timestamptz = pg_temp.at('10:00')),
  'a fully booked time is no longer offered');

-- The database constraint itself (not just the function) blocks overlaps.
select pg_temp.admin();
select throws_ok(
  format($$ insert into bookings (business_id, seq, booking_no, service_name, duration_minutes, price_cents, currency,
     member_id, customer_name, customer_phone, start_at, end_at, blocked_until, booking_date, token)
     values ('%s', 99, 'X', 'Haircut', 30, 800, 'BND', 'b2222222-2222-2222-2222-222222222222', 'X', '+6738300009',
     '%s', '%s', '%s', '%s', '%s') $$,
    (select id from ids where name = 'biz'), pg_temp.at('10:15'), pg_temp.at('10:45'), pg_temp.at('10:45'),
    pg_temp.d(), encode(gen_random_bytes(16), 'hex')),
  '23P01', null, 'exclusion constraint rejects overlapping bookings even on direct insert'
);

-- Reminders.
select is((select count(*)::int from scheduled_messages m join bookings b on b.id = m.booking_id
  where b.token = (select v ->> 'token' from vals where name = 'b1') and m.status = 'queued'), 2,
  '24h and 2h reminders are queued');
select is((select send_at from scheduled_messages m join bookings b on b.id = m.booking_id
  where b.token = (select v ->> 'token' from vals where name = 'b1') and m.template_key = 'booking_reminder_2h'),
  pg_temp.at('08:00'), '2h reminder time is right');

-- Customer reschedules and cancels.
select pg_temp.anon();
select is((public.get_booking_by_token((select v ->> 'token' from vals where name = 'b1')) ->> 'can_change')::boolean, true,
  'customer can change a booking well before it starts');
select ok(public.get_booking_by_token((select v ->> 'token' from vals where name = 'b1')) -> 'customer_phone' is null,
  'booking page does not expose the phone number');
select throws_like(
  format($$ select public.reschedule_booking_by_token('%s', '%s') $$, (select v ->> 'token' from vals where name = 'b1'), pg_temp.at('10:30')),
  'slot_taken', 'cannot reschedule into a time when no one is free');
select is((public.reschedule_booking_by_token((select v ->> 'token' from vals where name = 'b1'), pg_temp.at('14:00')) ->> 'start_at')::timestamptz,
  pg_temp.at('14:00'), 'customer reschedules to a free time');
select pg_temp.admin();
select is((select reschedule_count from bookings where token = (select v ->> 'token' from vals where name = 'b1')), 1,
  'reschedule is counted');
select is((select send_at from scheduled_messages m join bookings b on b.id = m.booking_id
  where b.token = (select v ->> 'token' from vals where name = 'b1') and m.template_key = 'booking_reminder_2h'),
  pg_temp.at('12:00'), 'reminder moves with the booking');
select pg_temp.anon();
insert into vals values ('b4', pg_temp.book('10:00', 'b2222222-2222-2222-2222-222222222222', '+6738300007'));
select ok((select v ->> 'booking_no' from vals where name = 'b4') is not null, 'the old time is free again after rescheduling');

select is(public.cancel_booking_by_token((select v ->> 'token' from vals where name = 'b2')) ->> 'status', 'cancelled',
  'customer cancels');
select pg_temp.admin();
select is((select count(*)::int from scheduled_messages m join bookings b on b.id = m.booking_id
  where b.token = (select v ->> 'token' from vals where name = 'b2') and m.status = 'queued'), 0,
  'cancelled booking reminders are skipped');
select pg_temp.anon();
select lives_ok($$ select pg_temp.book('10:45', 'b2222222-2222-2222-2222-222222222222', '+6738300008') $$,
  'a cancelled time can be booked again');

-- Too late to change: a booking starting in 1 hour (cutoff 2 hours).
select pg_temp.login('b2222222-2222-2222-2222-222222222222');
insert into vals values ('soon', public.create_booking_admin((select id from ids where name = 'biz'), jsonb_build_object(
  'service_id', (select id from ids where name = 'haircut'), 'member_id', 'b1111111-1111-1111-1111-111111111111',
  'start_at', date_trunc('minute', now()) + interval '1 hour', 'customer_name', 'Walk-in', 'customer_phone', '+6738300010')));
select is((select v ->> 'status' from vals where name = 'soon'), 'confirmed', 'staff-created bookings are confirmed');
select pg_temp.anon();
select throws_like(format($$ select public.cancel_booking_by_token('%s') $$, (select v ->> 'token' from vals where name = 'soon')),
  'too_late', 'customer cannot cancel inside the cut-off');

-- Team status changes.
select pg_temp.login('b2222222-2222-2222-2222-222222222222');
select lives_ok(format($$ select public.change_booking_status('%s', 'confirmed') $$,
  (select id from bookings where token = (select v ->> 'token' from vals where name = 'b1'))), 'staff confirms a booking');
select is((select count(*)::int from scheduled_messages m join bookings b on b.id = m.booking_id
  where b.token = (select v ->> 'token' from vals where name = 'b1') and m.template_key = 'booking_confirmed' and m.status = 'queued'), 1,
  'confirming queues a confirmation message');
select lives_ok(format($$ select public.mark_message_sent('%s') $$,
  (select m.id from scheduled_messages m join bookings b on b.id = m.booking_id
   where b.token = (select v ->> 'token' from vals where name = 'b1') and m.template_key = 'booking_confirmed')),
  'staff marks a message as sent');
select throws_ok($$ update scheduled_messages set status = 'sent' $$, '42501', null, 'messages cannot be edited directly');
select throws_ok($$ update bookings set price_cents = 0 $$, '42501', null, 'bookings cannot be edited directly');

-- Other business and anonymous access.
select pg_temp.login('b3333333-3333-3333-3333-333333333333');
select is((select count(*)::int from bookings), 0, 'other users cannot see bookings');
select is((select count(*)::int from scheduled_messages), 0, 'other users cannot see messages');
select is((select count(*)::int from slot_rules), 0, 'other users cannot see slot rules');
select throws_ok(format($$ select public.change_booking_status('%s', 'cancelled') $$,
  (select v ->> 'id' from vals where name = 'b1')),
  'P0002', null, 'other users cannot change bookings');
select pg_temp.anon();
select throws_ok($$ select * from bookings $$, '42501', null, 'anon cannot read bookings');
select throws_ok($$ select * from scheduled_messages $$, '42501', null, 'anon cannot read messages');

-- Prep summary for D: 2 pre-orders x 3 Nasi Katok at 11:00.
select pg_temp.login('b2222222-2222-2222-2222-222222222222');
select is((public.get_prep_summary((select id from ids where name = 'biz'), pg_temp.d()) -> 'products' -> 0 ->> 'quantity')::int, 6,
  'prep summary totals quantities per product');
select is((public.get_prep_summary((select id from ids where name = 'biz'), pg_temp.d()) -> 'slots' -> 0 ->> 'orders')::int, 2,
  'prep summary groups orders by slot');
select pg_temp.login('b3333333-3333-3333-3333-333333333333');
select is((public.get_prep_summary((select id from ids where name = 'biz'), pg_temp.d()) ->> 'order_count')::int, 0,
  'prep summary shows nothing to outsiders');

select * from finish();
rollback;
