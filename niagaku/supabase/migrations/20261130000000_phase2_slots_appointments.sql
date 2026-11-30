-- =====================================================================
-- Phase 2 — Pre-orders, pickup slots, appointments
-- Business mode, pickup slot rules, blackout dates, services, staff hours,
-- bookings (no double booking via exclusion constraint), scheduled
-- messages for click-to-chat reminders, prep summary.
-- =====================================================================

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------
-- Business settings
-- ---------------------------------------------------------------------
create type public.business_mode as enum ('orders', 'appointments', 'both');

alter table public.businesses
  add column mode public.business_mode not null default 'orders',
  add column allow_asap boolean not null default true,
  add column booking_step_minutes integer not null default 15
    check (booking_step_minutes in (5, 10, 15, 20, 30, 60)),
  add column booking_lead_minutes integer not null default 60
    check (booking_lead_minutes between 0 and 10080),
  add column booking_horizon_days integer not null default 30
    check (booking_horizon_days between 1 and 90),
  add column booking_change_cutoff_minutes integer not null default 120
    check (booking_change_cutoff_minutes between 0 and 10080),
  add column auto_confirm_bookings boolean not null default false;

grant update (mode, allow_asap, booking_step_minutes, booking_lead_minutes, booking_horizon_days,
  booking_change_cutoff_minutes, auto_confirm_bookings) on public.businesses to authenticated;

-- Local date + local time in a business time zone -> instant.
create or replace function public.local_ts(p_date date, p_time time, p_tz text)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (p_date + p_time) at time zone p_tz;
$$;

create or replace function public.local_date(p_at timestamptz, p_tz text)
returns date
language sql
stable
set search_path = ''
as $$
  select (p_at at time zone p_tz)::date;
$$;

-- ---------------------------------------------------------------------
-- Pickup slots and blackout dates
-- ---------------------------------------------------------------------
create table public.slot_rules (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7), -- ISO: 1 = Monday
  start_time time not null,
  end_time time not null,
  slot_minutes integer not null default 30 check (slot_minutes between 10 and 240),
  max_orders_per_slot integer not null default 10 check (max_orders_per_slot between 1 and 1000),
  lead_minutes integer not null default 30 check (lead_minutes between 0 and 10080),
  cutoff_time time,
  cutoff_days_before smallint not null default 0 check (cutoff_days_before in (0, 1)),
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  check (extract(epoch from (end_time - start_time)) / 60 >= slot_minutes)
);
create index slot_rules_business_idx on public.slot_rules (business_id, weekday);

create table public.blackout_dates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  date date not null,
  reason text check (char_length(reason) <= 80),
  created_at timestamptz not null default now(),
  unique (business_id, date)
);

create or replace function public.is_blackout(p_business_id uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.blackout_dates where business_id = p_business_id and date = p_date);
$$;

alter table public.orders add column scheduled_for timestamptz;
create index orders_business_scheduled_idx on public.orders (business_id, scheduled_for)
  where scheduled_for is not null;

-- All pickup slots for a business over a date range, with how many orders each holds.
-- `orderable` = lead time and cutoff still allow ordering now.
create or replace function public.pickup_slots(p_business_id uuid, p_from date, p_days integer)
returns table (slot_start timestamptz, slot_end timestamptz, capacity integer, taken integer, orderable boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select id, timezone from public.businesses where id = p_business_id
  ),
  days as (
    select (p_from + g)::date as d from generate_series(0, least(greatest(p_days, 1), 31) - 1) g
  ),
  raw as (
    select distinct on (s.slot_start)
      s.slot_start,
      s.slot_start + make_interval(mins => r.slot_minutes) as slot_end,
      r.max_orders_per_slot as capacity,
      r.lead_minutes,
      r.cutoff_time,
      r.cutoff_days_before,
      days.d,
      b.timezone
    from b
    cross join days
    join public.slot_rules r on r.business_id = b.id and r.weekday = extract(isodow from days.d)
    cross join lateral (
      select (t at time zone b.timezone) as slot_start
      from generate_series(
        days.d + r.start_time,
        days.d + r.end_time - make_interval(mins => r.slot_minutes),
        make_interval(mins => r.slot_minutes)
      ) t
    ) s
    where not public.is_blackout(b.id, days.d)
    order by s.slot_start, r.max_orders_per_slot desc
  )
  select
    raw.slot_start,
    raw.slot_end,
    raw.capacity,
    (select count(*)::int from public.orders o
     where o.business_id = p_business_id and o.scheduled_for = raw.slot_start and o.status <> 'cancelled'),
    now() + make_interval(mins => raw.lead_minutes) <= raw.slot_start
      and (raw.cutoff_time is null
           or now() < public.local_ts(raw.d - raw.cutoff_days_before, raw.cutoff_time, raw.timezone))
  from raw
  order by raw.slot_start;
$$;
revoke execute on function public.pickup_slots(uuid, date, integer) from public, anon, authenticated;

-- Public: available pickup slots (open for ordering, not full) for the next days.
create or replace function public.get_pickup_slots(p_slug text, p_from date, p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.businesses%rowtype;
  v_today date;
  v_last date;
begin
  select * into b from public.businesses where slug = lower(p_slug) and is_public and mode <> 'appointments';
  if b.id is null then
    return null;
  end if;
  v_today := public.local_date(now(), b.timezone);
  v_last := v_today + b.booking_horizon_days;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'start', s.slot_start, 'end', s.slot_end, 'remaining', s.capacity - s.taken) order by s.slot_start)
    from public.pickup_slots(b.id, greatest(p_from, v_today), least(p_days, 14)) s
    where s.orderable and s.taken < s.capacity and public.local_date(s.slot_start, b.timezone) <= v_last
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------
-- Services, staff hours, bookings
-- ---------------------------------------------------------------------
create table public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text check (char_length(description) <= 300),
  duration_minutes integer not null check (duration_minutes between 5 and 600),
  buffer_minutes integer not null default 0 check (buffer_minutes between 0 and 120),
  price_cents integer not null default 0 check (price_cents between 0 and 10000000),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);
create index services_business_idx on public.services (business_id, sort_order);
create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();

create table public.staff_availability (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  user_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  created_at timestamptz not null default now(),
  foreign key (business_id, user_id) references public.business_members (business_id, user_id) on delete cascade
);
create index staff_availability_idx on public.staff_availability (business_id, weekday);

create type public.booking_status as enum ('pending', 'confirmed', 'completed', 'no_show', 'cancelled');

create table public.booking_counters (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  last_seq integer not null default 0
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  seq integer not null,
  booking_no text not null,
  service_id uuid references public.services (id) on delete set null,
  service_name text not null,
  duration_minutes integer not null check (duration_minutes between 5 and 600),
  buffer_minutes integer not null default 0 check (buffer_minutes between 0 and 120),
  price_cents integer not null check (price_cents >= 0),
  currency public.currency_code not null,
  member_id uuid not null references auth.users (id),
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 80),
  customer_phone text not null check (customer_phone ~ '^\+[1-9][0-9]{6,14}$'),
  notes text check (char_length(notes) <= 300),
  start_at timestamptz not null,
  end_at timestamptz not null,
  -- end_at + buffer; set by the functions below (timestamptz arithmetic is not immutable,
  -- so it cannot be a generated column).
  blocked_until timestamptz not null,
  booking_date date not null,
  status public.booking_status not null default 'pending',
  token text not null unique check (token ~ '^[0-9a-f]{32}$'),
  source text not null default 'online' check (source in ('online', 'staff')),
  reschedule_count integer not null default 0,
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, seq),
  check (end_at > start_at),
  check (blocked_until >= end_at),
  -- The rule that makes double booking impossible, even under concurrency.
  constraint bookings_no_overlap exclude using gist (
    member_id with =,
    tstzrange(start_at, blocked_until, '[)') with &&
  ) where (status in ('pending', 'confirmed'))
);
create index bookings_business_date_idx on public.bookings (business_id, booking_date, start_at);
create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

create table public.booking_status_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  from_status public.booking_status,
  to_status public.booking_status not null,
  note text,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index booking_status_events_idx on public.booking_status_events (booking_id, created_at);

-- ---------------------------------------------------------------------
-- Scheduled messages (Phase 2: owner taps to send; Phase 4: automatic)
-- ---------------------------------------------------------------------
create type public.message_status as enum ('queued', 'sent', 'failed', 'skipped');

create table public.scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  to_phone text not null check (to_phone ~ '^\+[1-9][0-9]{6,14}$'),
  template_key text not null check (template_key in
    ('booking_confirmed', 'booking_reminder_24h', 'booking_reminder_2h', 'preorder_reminder')),
  payload jsonb not null default '{}'::jsonb,
  send_at timestamptz not null,
  status public.message_status not null default 'queued',
  channel text not null default 'click_to_chat' check (channel in ('click_to_chat', 'cloud_api')),
  order_id uuid references public.orders (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete cascade,
  sent_at timestamptz,
  sent_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index scheduled_messages_booking_key on public.scheduled_messages (booking_id, template_key)
  where booking_id is not null;
create unique index scheduled_messages_order_key on public.scheduled_messages (order_id, template_key)
  where order_id is not null;
create index scheduled_messages_due_idx on public.scheduled_messages (business_id, status, send_at);
create trigger scheduled_messages_updated_at before update on public.scheduled_messages
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.slot_rules enable row level security;
alter table public.blackout_dates enable row level security;
alter table public.services enable row level security;
alter table public.staff_availability enable row level security;
alter table public.booking_counters enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_status_events enable row level security;
alter table public.scheduled_messages enable row level security;

revoke all on public.slot_rules, public.blackout_dates, public.services, public.staff_availability,
  public.booking_counters, public.bookings, public.booking_status_events, public.scheduled_messages from anon;

-- Owner-managed configuration: members read, owners write.
create policy slot_rules_select on public.slot_rules for select to authenticated using (public.is_member(business_id));
create policy slot_rules_owner_all on public.slot_rules for all to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
create policy blackout_select on public.blackout_dates for select to authenticated using (public.is_member(business_id));
create policy blackout_owner_all on public.blackout_dates for all to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
create policy services_select on public.services for select to authenticated using (public.is_member(business_id));
create policy services_owner_insert on public.services for insert to authenticated
  with check (public.is_owner(business_id));
create policy services_owner_update on public.services for update to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
revoke delete on public.services from authenticated; -- archive instead

-- Working hours: owners edit anyone's; staff edit their own.
create policy availability_select on public.staff_availability for select to authenticated
  using (public.is_member(business_id));
create policy availability_write on public.staff_availability for all to authenticated
  using (public.is_owner(business_id) or (user_id = (select auth.uid()) and public.is_member(business_id)))
  with check (public.is_owner(business_id) or (user_id = (select auth.uid()) and public.is_member(business_id)));

-- Bookings, events and messages: members read; changes only through functions.
revoke all on public.booking_counters from authenticated;
create policy bookings_select on public.bookings for select to authenticated using (public.is_member(business_id));
revoke insert, update, delete on public.bookings from authenticated;
create policy booking_events_select on public.booking_status_events for select to authenticated
  using (public.is_member(business_id));
revoke insert, update, delete on public.booking_status_events from authenticated;
create policy messages_select on public.scheduled_messages for select to authenticated
  using (public.is_member(business_id));
revoke insert, update, delete on public.scheduled_messages from authenticated;

-- ---------------------------------------------------------------------
-- Message queue sync (triggers keep reminders in step with orders/bookings)
-- ---------------------------------------------------------------------
create or replace function public.upsert_message(
  p_business_id uuid, p_to text, p_template text, p_send_at timestamptz, p_payload jsonb,
  p_order_id uuid, p_booking_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Reminders whose time has already passed are not queued (nothing to remind).
  if p_send_at <= now() - interval '1 minute' and p_template <> 'booking_confirmed' then
    update public.scheduled_messages set status = 'skipped'
    where status = 'queued' and template_key = p_template
      and ((p_booking_id is not null and booking_id = p_booking_id) or (p_order_id is not null and order_id = p_order_id));
    return;
  end if;

  if p_booking_id is not null then
    insert into public.scheduled_messages (business_id, to_phone, template_key, payload, send_at, booking_id)
    values (p_business_id, p_to, p_template, p_payload, p_send_at, p_booking_id)
    on conflict (booking_id, template_key) where booking_id is not null do update
      set send_at = excluded.send_at, payload = excluded.payload, to_phone = excluded.to_phone,
          status = case when public.scheduled_messages.status = 'skipped' then 'queued'::public.message_status
                        else public.scheduled_messages.status end
      where public.scheduled_messages.status in ('queued', 'skipped');
  else
    insert into public.scheduled_messages (business_id, to_phone, template_key, payload, send_at, order_id)
    values (p_business_id, p_to, p_template, p_payload, p_send_at, p_order_id)
    on conflict (order_id, template_key) where order_id is not null do update
      set send_at = excluded.send_at, payload = excluded.payload, to_phone = excluded.to_phone,
          status = case when public.scheduled_messages.status = 'skipped' then 'queued'::public.message_status
                        else public.scheduled_messages.status end
      where public.scheduled_messages.status in ('queued', 'skipped');
  end if;
end;
$$;
revoke execute on function public.upsert_message(uuid, text, text, timestamptz, jsonb, uuid, uuid)
  from public, anon, authenticated;

create or replace function public.sync_booking_messages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payload jsonb;
  v_member text;
begin
  if new.status in ('cancelled', 'completed', 'no_show') then
    update public.scheduled_messages set status = 'skipped'
    where booking_id = new.id and status = 'queued';
    return new;
  end if;

  select coalesce(nullif(split_part(p.full_name, ' ', 1), ''), 'our team') into v_member
  from public.profiles p where p.id = new.member_id;

  v_payload := jsonb_build_object(
    'booking_no', new.booking_no, 'customer_name', new.customer_name, 'service_name', new.service_name,
    'start_at', new.start_at, 'member_name', coalesce(v_member, 'our team'), 'token', new.token,
    'business_name', (select name from public.businesses where id = new.business_id),
    'timezone', (select timezone from public.businesses where id = new.business_id));

  perform public.upsert_message(new.business_id, new.customer_phone, 'booking_reminder_24h',
    new.start_at - interval '24 hours', v_payload, null, new.id);
  perform public.upsert_message(new.business_id, new.customer_phone, 'booking_reminder_2h',
    new.start_at - interval '2 hours', v_payload, null, new.id);

  -- Confirmation message when a team member confirms (not for customer self-service).
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status is distinct from 'confirmed')
     and auth.uid() is not null then
    perform public.upsert_message(new.business_id, new.customer_phone, 'booking_confirmed', now(), v_payload, null, new.id);
  elsif tg_op = 'UPDATE' and new.start_at is distinct from old.start_at then
    -- Rescheduled: refresh the confirmation details if it has not been sent yet.
    update public.scheduled_messages set payload = v_payload
    where booking_id = new.id and template_key = 'booking_confirmed' and status = 'queued';
  end if;
  return new;
end;
$$;

create trigger bookings_sync_messages
  after insert or update of status, start_at, member_id on public.bookings
  for each row execute function public.sync_booking_messages();

create or replace function public.sync_order_messages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.scheduled_for is null then
    return new;
  end if;
  if new.status in ('cancelled', 'completed') then
    update public.scheduled_messages set status = 'skipped' where order_id = new.id and status = 'queued';
    return new;
  end if;
  perform public.upsert_message(new.business_id, new.customer_phone, 'preorder_reminder',
    new.scheduled_for - interval '1 hour',
    jsonb_build_object('order_no', new.order_no, 'customer_name', new.customer_name,
      'scheduled_for', new.scheduled_for, 'fulfilment', new.fulfilment, 'token', new.token,
      'business_name', (select name from public.businesses where id = new.business_id),
      'timezone', (select timezone from public.businesses where id = new.business_id)),
    new.id, null);
  return new;
end;
$$;

create trigger orders_sync_messages
  after insert or update of status, scheduled_for on public.orders
  for each row execute function public.sync_order_messages();

create or replace function public.mark_message_sent(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.scheduled_messages where id = p_message_id;
  if v_business is null or not public.is_member(v_business) then
    raise exception 'Message not found' using errcode = 'P0002';
  end if;
  update public.scheduled_messages set status = 'sent', sent_at = now(), sent_by = auth.uid()
  where id = p_message_id and status = 'queued';
end;
$$;

create or replace function public.skip_message(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.scheduled_messages where id = p_message_id;
  if v_business is null or not public.is_member(v_business) then
    raise exception 'Message not found' using errcode = 'P0002';
  end if;
  update public.scheduled_messages set status = 'skipped' where id = p_message_id and status = 'queued';
end;
$$;

-- ---------------------------------------------------------------------
-- Booking availability
-- ---------------------------------------------------------------------
-- Free start times for a service on a local date: inside the member's working
-- hours, not overlapping active bookings (including buffers), after lead time,
-- within the horizon, not on a blackout date.
create or replace function public.booking_slots(
  p_business_id uuid, p_service_id uuid, p_date date, p_member_id uuid default null,
  p_exclude_booking uuid default null
)
returns table (start_at timestamptz, member_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select * from public.businesses where id = p_business_id
  ),
  s as (
    select * from public.services
    where id = p_service_id and business_id = p_business_id and is_active and archived_at is null
  ),
  windows as (
    select a.user_id, a.start_time, a.end_time
    from public.staff_availability a
    join public.business_members m on m.business_id = a.business_id and m.user_id = a.user_id
    where a.business_id = p_business_id
      and a.weekday = extract(isodow from p_date)
      and (p_member_id is null or a.user_id = p_member_id)
  ),
  candidates as (
    select distinct w.user_id, (t at time zone b.timezone) as start_at, s.duration_minutes, s.buffer_minutes
    from b, s, windows w
    cross join lateral generate_series(
      p_date + w.start_time,
      p_date + w.end_time - make_interval(mins => s.duration_minutes),
      make_interval(mins => b.booking_step_minutes)
    ) t
  )
  select c.start_at, c.user_id
  from candidates c, b
  where c.start_at >= now() + make_interval(mins => b.booking_lead_minutes)
    and p_date <= public.local_date(now(), b.timezone) + b.booking_horizon_days
    and not public.is_blackout(p_business_id, p_date)
    and not exists (
      select 1 from public.bookings x
      where x.member_id = c.user_id
        and x.status in ('pending', 'confirmed')
        and (p_exclude_booking is null or x.id <> p_exclude_booking)
        and tstzrange(x.start_at, x.blocked_until, '[)')
            && tstzrange(c.start_at, c.start_at + make_interval(mins => c.duration_minutes + c.buffer_minutes), '[)')
    )
  order by c.start_at, c.user_id;
$$;
revoke execute on function public.booking_slots(uuid, uuid, date, uuid, uuid) from public, anon, authenticated;

-- Display name for a bookable member (first name only on public pages).
create or replace function public.member_display_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select nullif(split_part(trim(p.full_name), ' ', 1), '') from public.profiles p where p.id = p_user_id),
    'Team member');
$$;

-- Public: services, bookable staff and booking settings.
create or replace function public.get_booking_options(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.businesses%rowtype;
begin
  select * into b from public.businesses where slug = lower(p_slug) and is_public and mode <> 'orders';
  if b.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'business', jsonb_build_object('id', b.id, 'name', b.name, 'slug', b.slug, 'currency', b.currency,
      'timezone', b.timezone, 'logo_url', b.logo_url, 'whatsapp_number', b.whatsapp_number,
      'horizon_days', b.booking_horizon_days, 'today', public.local_date(now(), b.timezone)),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'description', s.description,
        'duration_minutes', s.duration_minutes, 'price_cents', s.price_cents) order by s.sort_order, s.created_at)
      from public.services s where s.business_id = b.id and s.is_active and s.archived_at is null
    ), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', public.member_display_name(m.user_id))
        order by m.created_at)
      from public.business_members m
      where m.business_id = b.id
        and exists (select 1 from public.staff_availability a where a.business_id = b.id and a.user_id = m.user_id)
    ), '[]'::jsonb)
  );
end;
$$;

-- Public: free times for a service on a date (optionally for one member).
create or replace function public.get_booking_slots(p_slug text, p_service_id uuid, p_date date, p_member_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.businesses%rowtype;
begin
  select * into b from public.businesses where slug = lower(p_slug) and is_public and mode <> 'orders';
  if b.id is null then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('start', t.start_at, 'members', t.members) order by t.start_at)
    from (
      select s.start_at, jsonb_agg(s.member_id) as members
      from public.booking_slots(b.id, p_service_id, p_date, p_member_id) s
      group by s.start_at
    ) t
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------
-- Booking writes
-- ---------------------------------------------------------------------
create or replace function public.booking_json(p_booking public.bookings)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_booking.id, 'booking_no', p_booking.booking_no, 'token', p_booking.token,
    'status', p_booking.status, 'service_name', p_booking.service_name,
    'duration_minutes', p_booking.duration_minutes, 'price_cents', p_booking.price_cents,
    'currency', p_booking.currency, 'start_at', p_booking.start_at, 'end_at', p_booking.end_at,
    'customer_name', p_booking.customer_name, 'notes', p_booking.notes,
    'member_name', public.member_display_name(p_booking.member_id),
    'business', (select jsonb_build_object('name', b.name, 'slug', b.slug, 'whatsapp_number', b.whatsapp_number,
                   'timezone', b.timezone, 'logo_url', b.logo_url)
                 from public.businesses b where b.id = p_booking.business_id)
  );
$$;
revoke execute on function public.booking_json(public.bookings) from public, anon, authenticated;

-- Insert a booking with the next number. Raises slot_taken on overlap.
create or replace function public.insert_booking(
  p_business public.businesses, p_service public.services, p_member uuid, p_start timestamptz,
  p_name text, p_phone text, p_notes text, p_status public.booking_status, p_source text
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq int;
  v_booking public.bookings%rowtype;
  v_end timestamptz := p_start + make_interval(mins => p_service.duration_minutes);
begin
  begin
    insert into public.booking_counters as bc (business_id, last_seq) values (p_business.id, 1)
    on conflict (business_id) do update set last_seq = bc.last_seq + 1
    returning last_seq into v_seq;

    insert into public.bookings (business_id, seq, booking_no, service_id, service_name, duration_minutes,
      buffer_minutes, price_cents, currency, member_id, customer_name, customer_phone, notes, start_at, end_at,
      blocked_until, booking_date, status, token, source)
    values (p_business.id, v_seq,
      p_business.order_prefix || '-B' || case when v_seq < 10000 then lpad(v_seq::text, 4, '0') else v_seq::text end,
      p_service.id, p_service.name, p_service.duration_minutes, p_service.buffer_minutes, p_service.price_cents,
      p_business.currency, p_member, p_name, p_phone, p_notes, p_start, v_end,
      v_end + make_interval(mins => p_service.buffer_minutes),
      public.local_date(p_start, p_business.timezone), p_status,
      encode(extensions.gen_random_bytes(16), 'hex'), p_source)
    returning * into v_booking;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = 'P0001';
  end;

  insert into public.booking_status_events (booking_id, business_id, from_status, to_status, actor_id, note)
  values (v_booking.id, p_business.id, null, v_booking.status, auth.uid(), p_source);
  return v_booking;
end;
$$;
revoke execute on function public.insert_booking(public.businesses, public.services, uuid, timestamptz, text, text,
  text, public.booking_status, text) from public, anon, authenticated;

-- Public booking. Error codes: shop_not_found, invalid:<field>, slot_taken, rate_limited, closed_day
create or replace function public.create_booking(p_slug text, p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  b public.businesses%rowtype;
  s public.services%rowtype;
  v_name text := trim(coalesce(p_payload ->> 'customer_name', ''));
  v_phone text := coalesce(p_payload ->> 'customer_phone', '');
  v_notes text := nullif(trim(coalesce(p_payload ->> 'notes', '')), '');
  v_member uuid;
  v_start timestamptz;
  v_choice uuid;
  v_booking public.bookings%rowtype;
begin
  select * into b from public.businesses where slug = lower(p_slug) and is_public and mode <> 'orders';
  if b.id is null then
    raise exception 'shop_not_found' using errcode = 'P0002';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'invalid:customer_name' using errcode = '22023';
  end if;
  if v_phone !~ '^\+[1-9][0-9]{6,14}$' then
    raise exception 'invalid:customer_phone' using errcode = '22023';
  end if;
  if v_notes is not null and char_length(v_notes) > 300 then
    raise exception 'invalid:notes' using errcode = '22023';
  end if;
  if coalesce(p_payload ->> 'service_id', '') !~ '^[0-9a-fA-F-]{36}$'
     or coalesce(p_payload ->> 'start_at', '') !~ '^\d{4}-\d{2}-\d{2}T' then
    raise exception 'invalid:slot' using errcode = '22023';
  end if;
  if coalesce(p_payload ->> 'member_id', '') ~ '^[0-9a-fA-F-]{36}$' then
    v_member := (p_payload ->> 'member_id')::uuid;
  end if;
  v_start := (p_payload ->> 'start_at')::timestamptz;

  select * into s from public.services
  where id = (p_payload ->> 'service_id')::uuid and business_id = b.id and is_active and archived_at is null;
  if s.id is null then
    raise exception 'invalid:service' using errcode = '22023';
  end if;

  if (select count(*) from public.bookings
      where business_id = b.id and customer_phone = v_phone and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  -- Pick the member: the requested one, or the least busy free member that day.
  select sl.member_id into v_choice
  from public.booking_slots(b.id, s.id, public.local_date(v_start, b.timezone), v_member) sl
  where sl.start_at = v_start
  order by (select count(*) from public.bookings x
            where x.member_id = sl.member_id and x.booking_date = public.local_date(v_start, b.timezone)
              and x.status in ('pending', 'confirmed')), sl.member_id
  limit 1;
  if v_choice is null then
    raise exception 'slot_taken' using errcode = 'P0001';
  end if;

  v_booking := public.insert_booking(b, s, v_choice, v_start, v_name, v_phone, v_notes,
    case when b.auto_confirm_bookings then 'confirmed'::public.booking_status else 'pending'::public.booking_status end,
    'online');
  return public.booking_json(v_booking);
end;
$$;

-- Customer page by token.
create or replace function public.get_booking_by_token(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.bookings%rowtype;
  b public.businesses%rowtype;
begin
  if p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select * into v from public.bookings where token = p_token;
  if v.id is null then
    return null;
  end if;
  select * into b from public.businesses where id = v.business_id;
  return public.booking_json(v) || jsonb_build_object(
    'service_id', v.service_id,
    'can_change', v.status in ('pending', 'confirmed')
                  and now() < v.start_at - make_interval(mins => b.booking_change_cutoff_minutes)
                  and v.reschedule_count < 3,
    'can_cancel', v.status in ('pending', 'confirmed')
                  and now() < v.start_at - make_interval(mins => b.booking_change_cutoff_minutes),
    'change_cutoff_minutes', b.booking_change_cutoff_minutes,
    'events', coalesce((select jsonb_agg(jsonb_build_object('status', e.to_status, 'note', e.note, 'at', e.created_at)
                        order by e.created_at) from public.booking_status_events e where e.booking_id = v.id), '[]'::jsonb)
  );
end;
$$;

-- Customer reschedules (same service; keeps the member if free, else any free member).
create or replace function public.reschedule_booking_by_token(p_token text, p_start timestamptz)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v public.bookings%rowtype;
  b public.businesses%rowtype;
  v_member uuid;
  v_end timestamptz;
begin
  select * into v from public.bookings where token = p_token and p_token ~ '^[0-9a-f]{32}$' for update;
  if v.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into b from public.businesses where id = v.business_id;
  if v.status not in ('pending', 'confirmed')
     or now() >= v.start_at - make_interval(mins => b.booking_change_cutoff_minutes) then
    raise exception 'too_late' using errcode = 'P0001';
  end if;
  if v.reschedule_count >= 3 then
    raise exception 'too_many_changes' using errcode = 'P0001';
  end if;
  if v.service_id is null then
    raise exception 'invalid:service' using errcode = '22023';
  end if;

  select sl.member_id into v_member
  from public.booking_slots(b.id, v.service_id, public.local_date(p_start, b.timezone), null, v.id) sl
  where sl.start_at = p_start
  order by (sl.member_id = v.member_id) desc, sl.member_id
  limit 1;
  if v_member is null then
    raise exception 'slot_taken' using errcode = 'P0001';
  end if;

  v_end := p_start + make_interval(mins => v.duration_minutes);
  begin
    update public.bookings set
      start_at = p_start, end_at = v_end, blocked_until = v_end + make_interval(mins => v.buffer_minutes),
      member_id = v_member, booking_date = public.local_date(p_start, b.timezone),
      reschedule_count = reschedule_count + 1,
      status = case when b.auto_confirm_bookings then status else 'pending'::public.booking_status end,
      status_changed_at = now()
    where id = v.id
    returning * into v;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = 'P0001';
  end;

  insert into public.booking_status_events (booking_id, business_id, from_status, to_status, note)
  values (v.id, v.business_id, v.status, v.status, 'rescheduled');
  return public.booking_json(v);
end;
$$;

create or replace function public.cancel_booking_by_token(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v public.bookings%rowtype;
  b public.businesses%rowtype;
  v_from public.booking_status;
begin
  select * into v from public.bookings where token = p_token and p_token ~ '^[0-9a-f]{32}$' for update;
  if v.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into b from public.businesses where id = v.business_id;
  if v.status not in ('pending', 'confirmed')
     or now() >= v.start_at - make_interval(mins => b.booking_change_cutoff_minutes) then
    raise exception 'too_late' using errcode = 'P0001';
  end if;
  v_from := v.status;
  update public.bookings set status = 'cancelled', status_changed_at = now() where id = v.id returning * into v;
  insert into public.booking_status_events (booking_id, business_id, from_status, to_status, note)
  values (v.id, v.business_id, v_from, 'cancelled', 'customer');
  return public.booking_json(v);
end;
$$;

-- Team: change status.
create or replace function public.change_booking_status(p_booking_id uuid, p_status public.booking_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.bookings%rowtype;
begin
  select * into v from public.bookings where id = p_booking_id for update;
  if v.id is null or not public.is_member(v.business_id) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  if v.status = p_status then
    return;
  end if;
  begin
    update public.bookings set status = p_status, status_changed_at = now() where id = v.id;
  exception when exclusion_violation then
    -- Re-activating a cancelled booking whose time was taken meanwhile.
    raise exception 'slot_taken' using errcode = 'P0001';
  end;
  insert into public.booking_status_events (booking_id, business_id, from_status, to_status, actor_id)
  values (v.id, v.business_id, v.status, p_status, auth.uid());
end;
$$;

-- Team: move a booking (may be outside working hours; never overlapping).
create or replace function public.reschedule_booking(p_booking_id uuid, p_start timestamptz, p_member_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.bookings%rowtype;
  v_member uuid;
  v_end timestamptz;
  v_tz text;
begin
  select * into v from public.bookings where id = p_booking_id for update;
  if v.id is null or not public.is_member(v.business_id) then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;
  v_member := coalesce(p_member_id, v.member_id);
  if not exists (select 1 from public.business_members where business_id = v.business_id and user_id = v_member) then
    raise exception 'invalid:member' using errcode = '22023';
  end if;
  select timezone into v_tz from public.businesses where id = v.business_id;
  v_end := p_start + make_interval(mins => v.duration_minutes);
  begin
    update public.bookings set start_at = p_start, end_at = v_end,
      blocked_until = v_end + make_interval(mins => v.buffer_minutes), member_id = v_member,
      booking_date = public.local_date(p_start, v_tz)
    where id = v.id;
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = 'P0001';
  end;
  insert into public.booking_status_events (booking_id, business_id, from_status, to_status, actor_id, note)
  values (v.id, v.business_id, v.status, v.status, auth.uid(), 'rescheduled');
end;
$$;

-- Team: add a booking for a walk-in or phone customer (confirmed straight away).
create or replace function public.create_booking_admin(p_business_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.businesses%rowtype;
  s public.services%rowtype;
  v_member uuid;
  v_booking public.bookings%rowtype;
begin
  if not public.is_member(p_business_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into b from public.businesses where id = p_business_id;
  select * into s from public.services
  where id = nullif(p_payload ->> 'service_id', '')::uuid and business_id = p_business_id and archived_at is null;
  if s.id is null then
    raise exception 'invalid:service' using errcode = '22023';
  end if;
  v_member := nullif(p_payload ->> 'member_id', '')::uuid;
  if v_member is null or not exists (select 1 from public.business_members where business_id = p_business_id and user_id = v_member) then
    raise exception 'invalid:member' using errcode = '22023';
  end if;
  if coalesce(p_payload ->> 'customer_phone', '') !~ '^\+[1-9][0-9]{6,14}$' then
    raise exception 'invalid:customer_phone' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_payload ->> 'customer_name', ''))) not between 1 and 80 then
    raise exception 'invalid:customer_name' using errcode = '22023';
  end if;
  v_booking := public.insert_booking(b, s, v_member, (p_payload ->> 'start_at')::timestamptz,
    trim(p_payload ->> 'customer_name'), p_payload ->> 'customer_phone', nullif(trim(coalesce(p_payload ->> 'notes', '')), ''),
    'confirmed', 'staff');
  return public.booking_json(v_booking);
end;
$$;

-- ---------------------------------------------------------------------
-- Orders: pre-orders in place_order, catalog flags, status page
-- ---------------------------------------------------------------------
create or replace function public.get_public_catalog(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.businesses%rowtype;
  v_today date;
begin
  select * into b from public.businesses where slug = lower(p_slug) and is_public;
  if b.id is null then
    return null;
  end if;
  v_today := public.local_date(now(), b.timezone);

  return jsonb_build_object(
    'business', jsonb_build_object(
      'id', b.id, 'name', b.name, 'slug', b.slug, 'category', b.category,
      'whatsapp_number', b.whatsapp_number, 'currency', b.currency, 'timezone', b.timezone,
      'address', b.address, 'logo_url', b.logo_url, 'opening_hours', b.opening_hours,
      'is_open', public.is_open_at(b.opening_hours, now(), b.timezone) and not public.is_blackout(b.id, v_today),
      'blackout_today', public.is_blackout(b.id, v_today),
      'mode', b.mode, 'allow_asap', b.allow_asap,
      'has_slots', exists (select 1 from public.slot_rules r where r.business_id = b.id),
      'has_services', exists (select 1 from public.services s where s.business_id = b.id and s.is_active and s.archived_at is null),
      'today', v_today
    ),
    'categories', case when b.mode = 'appointments' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order, c.created_at)
      from public.categories c
      where c.business_id = b.id
        and exists (select 1 from public.products p where p.category_id = c.id and p.archived_at is null)
    ), '[]'::jsonb) end,
    'products', case when b.mode = 'appointments' then '[]'::jsonb else coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id, 'category_id', p.category_id, 'name', p.name, 'description', p.description,
          'price_cents', p.price_cents, 'image_url', p.image_url,
          'remaining', case when p.daily_limit is null then null
                       else greatest(p.daily_limit - public.units_sold(b.id, p.id, v_today), 0) end,
          'sold_out', not p.is_available
                      or (p.daily_limit is not null and public.units_sold(b.id, p.id, v_today) >= p.daily_limit),
          'options', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', o.id, 'group_name', o.group_name, 'choices', o.choices,
              'required', o.required, 'max_choices', o.max_choices) order by o.sort_order)
            from public.product_options o where o.product_id = p.id
          ), '[]'::jsonb)
        ) order by p.sort_order, p.created_at)
      from public.products p
      where p.business_id = b.id and p.archived_at is null
    ), '[]'::jsonb) end
  );
end;
$$;

-- place_order now supports scheduled_for (pre-orders). New error codes:
-- asap_disabled, slot_unavailable, slot_full, ordering_disabled
create or replace function public.place_order(p_slug text, p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  b public.businesses%rowtype;
  v_now timestamptz := now();
  v_date date;
  v_today date;
  v_name text := trim(coalesce(p_payload ->> 'customer_name', ''));
  v_phone text := coalesce(p_payload ->> 'customer_phone', '');
  v_fulfilment text := coalesce(p_payload ->> 'fulfilment', '');
  v_address text := nullif(trim(coalesce(p_payload ->> 'address', '')), '');
  v_notes text := nullif(trim(coalesce(p_payload ->> 'notes', '')), '');
  v_items jsonb := p_payload -> 'items';
  v_scheduled timestamptz;
  v_slot record;
  v_item jsonb;
  v_product public.products%rowtype;
  v_option public.product_options%rowtype;
  v_selected jsonb;
  v_choice_ids jsonb;
  v_choice jsonb;
  v_qty int;
  v_unit int;
  v_line int;
  v_option_snap jsonb;
  v_snapshot jsonb := '[]'::jsonb;
  v_subtotal int := 0;
  v_count int := 0;
  v_requested record;
  v_sold int;
  v_seq int;
  v_order_no text;
  v_token text := encode(extensions.gen_random_bytes(16), 'hex');
  v_order public.orders%rowtype;
begin
  select * into b from public.businesses where slug = lower(p_slug) and is_public;
  if b.id is null then
    raise exception 'shop_not_found' using errcode = 'P0002';
  end if;
  if b.mode = 'appointments' then
    raise exception 'ordering_disabled' using errcode = 'P0001';
  end if;
  v_today := public.local_date(v_now, b.timezone);

  if coalesce(p_payload ->> 'scheduled_for', '') <> '' then
    -- Pre-order for a pickup slot.
    if (p_payload ->> 'scheduled_for') !~ '^\d{4}-\d{2}-\d{2}T' then
      raise exception 'invalid:scheduled_for' using errcode = '22023';
    end if;
    v_scheduled := (p_payload ->> 'scheduled_for')::timestamptz;
    v_date := public.local_date(v_scheduled, b.timezone);
    if v_date > v_today + b.booking_horizon_days then
      raise exception 'slot_unavailable' using errcode = 'P0001';
    end if;
    -- Serialise checkouts for the same slot so capacity cannot be exceeded.
    perform pg_advisory_xact_lock(hashtextextended(b.id::text || '|' || v_scheduled::text, 0));
    select * into v_slot from public.pickup_slots(b.id, v_date, 1) s where s.slot_start = v_scheduled;
    if v_slot.slot_start is null or not v_slot.orderable then
      raise exception 'slot_unavailable' using errcode = 'P0001';
    end if;
    if v_slot.taken >= v_slot.capacity then
      raise exception 'slot_full' using errcode = 'P0001';
    end if;
  else
    -- Order now.
    if not b.allow_asap then
      raise exception 'asap_disabled' using errcode = 'P0001';
    end if;
    if not public.is_open_at(b.opening_hours, v_now, b.timezone) or public.is_blackout(b.id, v_today) then
      raise exception 'shop_closed' using errcode = 'P0001';
    end if;
    v_date := v_today;
  end if;

  -- Validate contact details.
  if char_length(v_name) not between 1 and 80 then
    raise exception 'invalid:customer_name' using errcode = '22023';
  end if;
  if v_phone !~ '^\+[1-9][0-9]{6,14}$' then
    raise exception 'invalid:customer_phone' using errcode = '22023';
  end if;
  if v_fulfilment not in ('pickup', 'delivery') then
    raise exception 'invalid:fulfilment' using errcode = '22023';
  end if;
  if v_fulfilment = 'delivery' and (v_address is null or char_length(v_address) > 200) then
    raise exception 'invalid:address' using errcode = '22023';
  end if;
  if v_notes is not null and char_length(v_notes) > 300 then
    raise exception 'invalid:notes' using errcode = '22023';
  end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) not between 1 and 30 then
    raise exception 'invalid:items' using errcode = '22023';
  end if;

  -- Abuse guards.
  if (select count(*) from public.orders
      where business_id = b.id and customer_phone = v_phone and created_at > v_now - interval '10 minutes') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if (select count(*) from public.orders
      where business_id = b.id and created_at > v_now - interval '1 minute') >= 60 then
    raise exception 'busy' using errcode = 'P0001';
  end if;

  perform 1 from public.products
  where business_id = b.id
    and id in (select (i ->> 'product_id')::uuid from jsonb_array_elements(v_items) i
               where (i ->> 'product_id') ~ '^[0-9a-fA-F-]{36}$')
  order by id
  for update;

  for v_item in select * from jsonb_array_elements(v_items) loop
    if coalesce(v_item ->> 'product_id', '') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item ->> 'quantity', '') !~ '^[0-9]+$' then
      raise exception 'invalid:items' using errcode = '22023';
    end if;
    v_qty := (v_item ->> 'quantity')::int;
    if v_qty not between 1 and 99 then
      raise exception 'invalid:quantity' using errcode = '22023';
    end if;

    select * into v_product from public.products
    where id = (v_item ->> 'product_id')::uuid and business_id = b.id;
    if v_product.id is null or v_product.archived_at is not null then
      raise exception 'invalid:items' using errcode = '22023';
    end if;
    if not v_product.is_available then
      raise exception 'sold_out:%', v_product.name using errcode = 'P0001';
    end if;

    if exists (
      select 1 from jsonb_array_elements(coalesce(v_item -> 'options', '[]'::jsonb)) s
      where not exists (
        select 1 from public.product_options o
        where o.product_id = v_product.id and o.id::text = s ->> 'option_id'
      )
    ) then
      raise exception 'invalid:options' using errcode = '22023';
    end if;

    v_unit := v_product.price_cents;
    v_option_snap := '[]'::jsonb;
    for v_option in select * from public.product_options where product_id = v_product.id order by sort_order loop
      select s -> 'choice_ids' into v_choice_ids
      from jsonb_array_elements(coalesce(v_item -> 'options', '[]'::jsonb)) s
      where s ->> 'option_id' = v_option.id::text
      limit 1;
      v_choice_ids := coalesce(v_choice_ids, '[]'::jsonb);
      if jsonb_typeof(v_choice_ids) <> 'array'
         or jsonb_array_length(v_choice_ids) > v_option.max_choices
         or (v_option.required and jsonb_array_length(v_choice_ids) = 0)
         or (select count(distinct x) from jsonb_array_elements_text(v_choice_ids) x) <> jsonb_array_length(v_choice_ids) then
        raise exception 'invalid:options' using errcode = '22023';
      end if;
      for v_selected in select * from jsonb_array_elements(v_choice_ids) loop
        select c into v_choice from jsonb_array_elements(v_option.choices) c where c ->> 'id' = v_selected #>> '{}';
        if v_choice is null then
          raise exception 'invalid:options' using errcode = '22023';
        end if;
        v_unit := v_unit + (v_choice ->> 'price_delta_cents')::int;
        v_option_snap := v_option_snap || jsonb_build_array(jsonb_build_object(
          'group', v_option.group_name, 'choice', v_choice ->> 'label',
          'price_delta_cents', (v_choice ->> 'price_delta_cents')::int));
        v_choice := null;
      end loop;
    end loop;

    v_unit := greatest(v_unit, 0);
    v_line := v_unit * v_qty;
    v_subtotal := v_subtotal + v_line;
    v_count := v_count + v_qty;
    v_snapshot := v_snapshot || jsonb_build_array(jsonb_build_object(
      'product_id', v_product.id, 'name', v_product.name, 'quantity', v_qty,
      'base_price_cents', v_product.price_cents, 'unit_price_cents', v_unit,
      'options', v_option_snap, 'line_total_cents', v_line));
  end loop;

  -- Daily limits apply to the fulfilment date (the pickup day for pre-orders).
  for v_requested in
    select (s ->> 'product_id')::uuid as product_id, sum((s ->> 'quantity')::int) as qty
    from jsonb_array_elements(v_snapshot) s group by 1
  loop
    select * into v_product from public.products where id = v_requested.product_id;
    if v_product.daily_limit is not null then
      v_sold := public.units_sold(b.id, v_product.id, v_date);
      if v_sold >= v_product.daily_limit then
        raise exception 'sold_out:%', v_product.name using errcode = 'P0001';
      end if;
      if v_sold + v_requested.qty > v_product.daily_limit then
        raise exception 'limit_exceeded:%:%', v_product.name, v_product.daily_limit - v_sold using errcode = 'P0001';
      end if;
    end if;
  end loop;

  insert into public.order_counters as oc (business_id, last_seq) values (b.id, 1)
  on conflict (business_id) do update set last_seq = oc.last_seq + 1
  returning last_seq into v_seq;
  v_order_no := b.order_prefix || '-' || case when v_seq < 10000 then lpad(v_seq::text, 4, '0') else v_seq::text end;

  insert into public.orders (business_id, seq, order_no, customer_name, customer_phone, items, item_count,
    subtotal_cents, currency, notes, fulfilment, address, token, order_date, scheduled_for)
  values (b.id, v_seq, v_order_no, v_name, v_phone, v_snapshot, v_count, v_subtotal, b.currency, v_notes,
    v_fulfilment::public.fulfilment_type, case when v_fulfilment = 'delivery' then v_address end, v_token, v_date,
    v_scheduled)
  returning * into v_order;

  insert into public.order_status_events (order_id, business_id, from_status, to_status, actor_id)
  values (v_order.id, b.id, null, 'new', auth.uid());

  return jsonb_build_object(
    'token', v_order.token, 'order_no', v_order.order_no, 'items', v_order.items,
    'subtotal_cents', v_order.subtotal_cents, 'currency', v_order.currency,
    'customer_name', v_order.customer_name, 'fulfilment', v_order.fulfilment,
    'address', v_order.address, 'notes', v_order.notes, 'scheduled_for', v_order.scheduled_for,
    'business', jsonb_build_object('name', b.name, 'whatsapp_number', b.whatsapp_number, 'timezone', b.timezone)
  );
end;
$$;

create or replace function public.get_order_by_token(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'order_no', o.order_no, 'status', o.status, 'items', o.items, 'subtotal_cents', o.subtotal_cents,
    'currency', o.currency, 'customer_name', o.customer_name, 'fulfilment', o.fulfilment,
    'address', o.address, 'notes', o.notes, 'created_at', o.created_at, 'scheduled_for', o.scheduled_for,
    'business', jsonb_build_object('name', b.name, 'slug', b.slug, 'whatsapp_number', b.whatsapp_number,
      'timezone', b.timezone, 'logo_url', b.logo_url),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('status', e.to_status, 'at', e.created_at) order by e.created_at)
      from public.order_status_events e where e.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  join public.businesses b on b.id = o.business_id
  where p_token ~ '^[0-9a-f]{32}$' and o.token = p_token;
$$;

-- ---------------------------------------------------------------------
-- Prep summary (members; security invoker so RLS applies)
-- ---------------------------------------------------------------------
create or replace function public.get_prep_summary(p_business_id uuid, p_date date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with o as (
    select * from public.orders
    where business_id = p_business_id and order_date = p_date and status <> 'cancelled'
  ),
  items as (
    select o.scheduled_for, i ->> 'name' as name, (i ->> 'quantity')::int as qty, i -> 'options' as options
    from o, jsonb_array_elements(o.items) i
  )
  select jsonb_build_object(
    'order_count', (select count(*) from o),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object('name', p.name, 'quantity', p.qty, 'options', p.options) order by p.qty desc, p.name)
      from (
        select it.name, sum(it.qty)::int as qty,
          coalesce((
            select jsonb_agg(jsonb_build_object('label', x.label, 'quantity', x.qty) order by x.qty desc, x.label)
            from (
              select (opt ->> 'group') || ': ' || (opt ->> 'choice') as label, sum(it2.qty)::int as qty
              from items it2, jsonb_array_elements(it2.options) opt
              where it2.name = it.name
              group by 1
            ) x
          ), '[]'::jsonb) as options
        from items it group by it.name
      ) p
    ), '[]'::jsonb),
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object('slot', s.scheduled_for, 'orders', s.orders, 'items', s.items)
        order by s.scheduled_for nulls first)
      from (
        select o.scheduled_for, count(distinct o.id)::int as orders,
          (select jsonb_agg(jsonb_build_object('name', q.name, 'quantity', q.qty) order by q.name)
           from (select it.name, sum(it.qty)::int as qty from items it
                 where it.scheduled_for is not distinct from o.scheduled_for group by it.name) q) as items
        from o group by o.scheduled_for
      ) s
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
revoke execute on function public.get_pickup_slots(text, date, integer), public.get_booking_options(text),
  public.get_booking_slots(text, uuid, date, uuid), public.create_booking(text, jsonb),
  public.get_booking_by_token(text), public.reschedule_booking_by_token(text, timestamptz),
  public.cancel_booking_by_token(text) from public;
grant execute on function public.get_pickup_slots(text, date, integer), public.get_booking_options(text),
  public.get_booking_slots(text, uuid, date, uuid), public.create_booking(text, jsonb),
  public.get_booking_by_token(text), public.reschedule_booking_by_token(text, timestamptz),
  public.cancel_booking_by_token(text) to anon, authenticated;

revoke execute on function public.change_booking_status(uuid, public.booking_status),
  public.reschedule_booking(uuid, timestamptz, uuid), public.create_booking_admin(uuid, jsonb),
  public.mark_message_sent(uuid), public.skip_message(uuid), public.get_prep_summary(uuid, date),
  public.is_blackout(uuid, date), public.member_display_name(uuid) from public, anon;
grant execute on function public.change_booking_status(uuid, public.booking_status),
  public.reschedule_booking(uuid, timestamptz, uuid), public.create_booking_admin(uuid, jsonb),
  public.mark_message_sent(uuid), public.skip_message(uuid), public.get_prep_summary(uuid, date)
  to authenticated;
revoke execute on function public.is_blackout(uuid, date), public.member_display_name(uuid) from authenticated;

-- ---------------------------------------------------------------------
-- Realtime for the bookings calendar
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.bookings;
  end if;
end;
$$;
