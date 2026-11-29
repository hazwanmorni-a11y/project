-- =====================================================================
-- Phase 0 — Foundation
-- Tenancy: businesses, members, invites, profiles, audit log, logo storage.
-- Every table has RLS. Writes that span tables go through security-definer
-- functions so they are atomic and always audited.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.business_category as enum (
  'food', 'cafe', 'barber_salon', 'tailor', 'tutor', 'home_services', 'retail', 'other'
);
create type public.member_role as enum ('owner', 'staff');
create type public.currency_code as enum ('BND', 'SGD', 'MYR');

-- ---------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.is_valid_timezone(tz text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  perform now() at time zone tz;
  return true;
exception when others then
  return false;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles (one per auth user)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 100),
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  locale text not null default 'en' check (locale in ('en', 'ms')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100), ''),
    case when new.phone is not null and new.phone <> '' then '+' || ltrim(new.phone, '+') end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- businesses (the tenant)
-- ---------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique
    check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' and slug !~ '--'),
  category public.business_category not null,
  whatsapp_number text not null check (whatsapp_number ~ '^\+[1-9][0-9]{6,14}$'),
  currency public.currency_code not null default 'BND',
  timezone text not null default 'Asia/Brunei' check (public.is_valid_timezone(timezone)),
  address text check (char_length(address) <= 200),
  logo_url text check (char_length(logo_url) <= 500),
  opening_hours jsonb not null default '{}'::jsonb check (jsonb_typeof(opening_hours) = 'object'),
  is_public boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger businesses_updated_at
  before update on public.businesses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- business_members
-- ---------------------------------------------------------------------
create table public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create index business_members_user_id_idx on public.business_members (user_id);

-- ---------------------------------------------------------------------
-- business_invites (staff invites by email; token stored only as a hash)
-- ---------------------------------------------------------------------
create table public.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.member_role not null default 'staff' check (role = 'staff'),
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz
);

create unique index business_invites_one_pending_per_email
  on public.business_invites (business_id, email)
  where accepted_at is null and revoked_at is null;

-- ---------------------------------------------------------------------
-- audit_log (append-only)
-- ---------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  business_id uuid references public.businesses (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_business_created_idx on public.audit_log (business_id, created_at desc);

create or replace function public.write_audit(
  p_business_id uuid,
  p_action text,
  p_target_type text default null,
  p_target_id text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (business_id, actor_id, action, target_type, target_id, metadata)
  values (p_business_id, auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_metadata, '{}'::jsonb));
$$;

-- Internal only: never callable through the API.
revoke execute on function public.write_audit(uuid, text, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Membership helpers (security definer so policies never recurse)
-- ---------------------------------------------------------------------
create or replace function public.is_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_owner(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

create or replace function public.shares_business_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members mine
    join public.business_members theirs on theirs.business_id = mine.business_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.business_invites enable row level security;
alter table public.audit_log enable row level security;

-- Anonymous visitors never touch base tables; the public page uses public_businesses.
revoke all on public.profiles, public.businesses, public.business_members,
  public.business_invites, public.audit_log from anon;

-- profiles: see yourself and teammates; edit only yourself (limited columns).
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_business_with(id));

revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone, locale) on public.profiles to authenticated;

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- businesses: members read; owners update editable columns. Create via create_business().
create policy businesses_select_members on public.businesses
  for select to authenticated
  using (public.is_member(id));

revoke insert, update, delete on public.businesses from authenticated;
grant update (name, slug, category, whatsapp_number, currency, timezone, address,
  logo_url, opening_hours, is_public) on public.businesses to authenticated;

create policy businesses_update_owner on public.businesses
  for update to authenticated
  using (public.is_owner(id))
  with check (public.is_owner(id));

-- business_members: members see their team. Changes only via functions.
create policy business_members_select on public.business_members
  for select to authenticated
  using (public.is_member(business_id));

revoke insert, update, delete on public.business_members from authenticated;

-- business_invites: owners see invites. Changes only via functions.
create policy business_invites_select_owner on public.business_invites
  for select to authenticated
  using (public.is_owner(business_id));

revoke insert, update, delete on public.business_invites from authenticated;
-- Never expose token hashes, even to owners.
revoke select on public.business_invites from authenticated;
grant select (id, business_id, email, role, invited_by, created_at, expires_at,
  accepted_at, accepted_by, revoked_at) on public.business_invites to authenticated;

-- audit_log: owners read; nobody updates or deletes.
create policy audit_log_select_owner on public.audit_log
  for select to authenticated
  using (public.is_owner(business_id));

revoke insert, update, delete, truncate on public.audit_log from authenticated, anon;

-- ---------------------------------------------------------------------
-- Audit trigger for business profile changes
-- ---------------------------------------------------------------------
create or replace function public.audit_business_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed text[];
begin
  select coalesce(array_agg(n.key order by n.key), '{}')
  into changed
  from jsonb_each(to_jsonb(new)) n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value and n.key <> 'updated_at';

  if array_length(changed, 1) > 0 then
    perform public.write_audit(new.id, 'business.updated', 'business', new.id::text,
      jsonb_build_object('fields', to_jsonb(changed)));
  end if;
  return new;
end;
$$;

create trigger businesses_audit_update
  after update on public.businesses
  for each row execute function public.audit_business_update();

-- ---------------------------------------------------------------------
-- Public, read-only view for /b/[slug]. Owner-rights view that exposes
-- only safe columns of public businesses (no created_by, no timestamps).
-- ---------------------------------------------------------------------
create view public.public_businesses
with (security_invoker = false, security_barrier = true)
as
  select id, name, slug, category, whatsapp_number, currency, timezone, address,
    logo_url, opening_hours
  from public.businesses
  where is_public;

revoke all on public.public_businesses from anon, authenticated;
grant select on public.public_businesses to anon, authenticated;

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------

-- Is a slug free? (Reserved words are checked in the app.)
create or replace function public.is_slug_available(p_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.businesses where slug = lower(p_slug));
$$;

revoke execute on function public.is_slug_available(text) from public, anon;
grant execute on function public.is_slug_available(text) to authenticated;

-- Create a business and make the caller its owner, atomically.
create or replace function public.create_business(
  p_name text,
  p_slug text,
  p_category public.business_category,
  p_whatsapp_number text,
  p_currency public.currency_code default 'BND',
  p_timezone text default 'Asia/Brunei',
  p_address text default null,
  p_opening_hours jsonb default '{}'::jsonb,
  p_is_public boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  -- Light abuse guard: at most 10 businesses per user.
  if (select count(*) from public.business_members where user_id = v_user and role = 'owner') >= 10 then
    raise exception 'Business limit reached' using errcode = 'P0001';
  end if;

  insert into public.businesses (name, slug, category, whatsapp_number, currency, timezone,
    address, opening_hours, is_public, created_by)
  values (p_name, lower(p_slug), p_category, p_whatsapp_number, p_currency, p_timezone,
    p_address, coalesce(p_opening_hours, '{}'::jsonb), p_is_public, v_user)
  returning id into v_id;

  insert into public.business_members (business_id, user_id, role)
  values (v_id, v_user, 'owner');

  perform public.write_audit(v_id, 'business.created', 'business', v_id::text,
    jsonb_build_object('slug', lower(p_slug)));

  return v_id;
end;
$$;

revoke execute on function public.create_business(text, text, public.business_category, text,
  public.currency_code, text, text, jsonb, boolean) from public, anon;
grant execute on function public.create_business(text, text, public.business_category, text,
  public.currency_code, text, text, jsonb, boolean) to authenticated;

-- Owner invites a staff member by email. Returns the raw token exactly once.
create or replace function public.create_invite(p_business_id uuid, p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_id uuid;
begin
  if not public.is_owner(p_business_id) then
    raise exception 'Only owners can invite' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.business_members m
    join auth.users u on u.id = m.user_id
    where m.business_id = p_business_id and lower(u.email) = v_email
  ) then
    raise exception 'Already a member' using errcode = 'P0001';
  end if;

  -- Replace any pending invite for the same email.
  update public.business_invites
  set revoked_at = now()
  where business_id = p_business_id and email = v_email
    and accepted_at is null and revoked_at is null;

  insert into public.business_invites (business_id, email, token_hash, invited_by)
  values (p_business_id, v_email, encode(extensions.digest(v_token, 'sha256'), 'hex'), auth.uid())
  returning id into v_id;

  perform public.write_audit(p_business_id, 'member.invited', 'invite', v_id::text,
    jsonb_build_object('email', v_email, 'role', 'staff'));

  return v_token;
end;
$$;

revoke execute on function public.create_invite(uuid, text) from public, anon;
grant execute on function public.create_invite(uuid, text) to authenticated;

-- Owner revokes a pending invite.
create or replace function public.revoke_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.business_invites
  where id = p_invite_id and accepted_at is null and revoked_at is null;

  if v_business is null or not public.is_owner(v_business) then
    raise exception 'Invite not found' using errcode = 'P0002';
  end if;

  update public.business_invites set revoked_at = now() where id = p_invite_id;
  perform public.write_audit(v_business, 'member.invite_revoked', 'invite', p_invite_id::text);
end;
$$;

revoke execute on function public.revoke_invite(uuid) from public, anon;
grant execute on function public.revoke_invite(uuid) to authenticated;

-- Minimal invite details for the accept page (business name only), by token.
create or replace function public.get_invite(p_token text)
returns table (business_name text, email text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.name, i.email,
    case
      when i.revoked_at is not null then 'revoked'
      when i.accepted_at is not null then 'accepted'
      when i.expires_at < now() then 'expired'
      else 'pending'
    end
  from public.business_invites i
  join public.businesses b on b.id = i.business_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;

revoke execute on function public.get_invite(text) from public, anon;
grant execute on function public.get_invite(text) to authenticated;

-- Signed-in user accepts an invite addressed to their email.
create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_invite public.business_invites%rowtype;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select lower(email) into v_email from auth.users where id = v_user;

  select * into v_invite from public.business_invites
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  for update;

  if v_invite.id is null or v_invite.revoked_at is not null then
    raise exception 'Invite not found' using errcode = 'P0002';
  end if;
  if v_invite.accepted_at is not null then
    raise exception 'Invite already used' using errcode = 'P0001';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'Invite expired' using errcode = 'P0001';
  end if;
  if v_invite.email <> v_email then
    raise exception 'This invite is for a different email' using errcode = '42501';
  end if;

  insert into public.business_members (business_id, user_id, role)
  values (v_invite.business_id, v_user, v_invite.role)
  on conflict (business_id, user_id) do nothing;

  update public.business_invites
  set accepted_at = now(), accepted_by = v_user
  where id = v_invite.id;

  perform public.write_audit(v_invite.business_id, 'member.joined', 'member', v_user::text,
    jsonb_build_object('email', v_email, 'role', v_invite.role));

  return v_invite.business_id;
end;
$$;

revoke execute on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;

-- Owner removes a staff member (owners cannot be removed, so the last owner is safe).
create or replace function public.remove_member(p_business_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.member_role;
begin
  if not public.is_owner(p_business_id) then
    raise exception 'Only owners can remove members' using errcode = '42501';
  end if;

  select role into v_role from public.business_members
  where business_id = p_business_id and user_id = p_user_id;

  if v_role is null then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  if v_role = 'owner' then
    raise exception 'Owners cannot be removed' using errcode = 'P0001';
  end if;

  delete from public.business_members
  where business_id = p_business_id and user_id = p_user_id;

  perform public.write_audit(p_business_id, 'member.removed', 'member', p_user_id::text);
end;
$$;

revoke execute on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;

-- Team list with emails (members only see their own business's team).
create or replace function public.list_team(p_business_id uuid)
returns table (user_id uuid, email text, full_name text, role public.member_role, joined_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, p.full_name, m.role, m.created_at
  from public.business_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where m.business_id = p_business_id and public.is_member(p_business_id)
  order by m.role, m.created_at;
$$;

revoke execute on function public.list_team(uuid) from public, anon;
grant execute on function public.list_team(uuid) to authenticated;

-- Helper functions are safe for authenticated (they only answer about the caller).
revoke execute on function public.is_member(uuid), public.is_owner(uuid),
  public.shares_business_with(uuid) from public, anon;
grant execute on function public.is_member(uuid), public.is_owner(uuid),
  public.shares_business_with(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Storage: business logos. Public read; owners write into <business_id>/...
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create or replace function public.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

create policy logos_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and public.is_owner(public.try_uuid((storage.foldername(name))[1]))
  );

create policy logos_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'logos' and public.is_owner(public.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'logos' and public.is_owner(public.try_uuid((storage.foldername(name))[1])));

create policy logos_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'logos' and public.is_owner(public.try_uuid((storage.foldername(name))[1])));
