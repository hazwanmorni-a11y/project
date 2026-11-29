-- =====================================================================
-- Phase 1 — WhatsApp order catalog
-- Catalog (categories, products, options), orders with gap-free numbers,
-- status history, public checkout via place_order(), realtime on orders.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Order number prefix on businesses (e.g. "WD" -> WD-0001)
-- ---------------------------------------------------------------------
create or replace function public.default_order_prefix(p_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  words text[];
  result text := '';
begin
  words := array_remove(regexp_split_to_array(upper(coalesce(p_name, '')), '[^A-Z]+'), '');
  if array_length(words, 1) >= 2 then
    for i in 1 .. least(array_length(words, 1), 3) loop
      result := result || left(words[i], 1);
    end loop;
  elsif array_length(words, 1) = 1 then
    result := left(words[1], 2);
  end if;
  if char_length(result) < 2 then
    result := 'NK';
  end if;
  return result;
end;
$$;

alter table public.businesses add column order_prefix text;
update public.businesses set order_prefix = public.default_order_prefix(name);
alter table public.businesses
  alter column order_prefix set not null,
  add constraint businesses_order_prefix_check check (order_prefix ~ '^[A-Z]{2,4}$');

create or replace function public.set_default_order_prefix()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.order_prefix is null then
    new.order_prefix := public.default_order_prefix(new.name);
  end if;
  return new;
end;
$$;

create trigger businesses_default_order_prefix
  before insert on public.businesses
  for each row execute function public.set_default_order_prefix();

grant update (order_prefix) on public.businesses to authenticated;

-- ---------------------------------------------------------------------
-- Opening hours in SQL (twin of src/lib/hours.ts; same test cases)
-- ---------------------------------------------------------------------
create or replace function public.hhmm_to_minutes(p_value text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select split_part(p_value, ':', 1)::int * 60 + split_part(p_value, ':', 2)::int;
$$;

create or replace function public.is_open_at(p_hours jsonb, p_at timestamptz, p_tz text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  days constant text[] := array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  local_ts timestamp := p_at at time zone p_tz;
  dow int := extract(isodow from local_ts)::int;
  today text := days[dow];
  yesterday text := days[((dow + 5) % 7) + 1];
  minutes int := extract(hour from local_ts)::int * 60 + extract(minute from local_ts)::int;
  r jsonb;
  o int;
  c int;
begin
  if jsonb_typeof(p_hours -> today) = 'array' then
    for r in select * from jsonb_array_elements(p_hours -> today) loop
      o := public.hhmm_to_minutes(r ->> 'open');
      c := public.hhmm_to_minutes(r ->> 'close');
      if (c <= o and minutes >= o) or (c > o and minutes >= o and minutes < c) then
        return true;
      end if;
    end loop;
  end if;
  if jsonb_typeof(p_hours -> yesterday) = 'array' then
    for r in select * from jsonb_array_elements(p_hours -> yesterday) loop
      o := public.hhmm_to_minutes(r ->> 'open');
      c := public.hhmm_to_minutes(r ->> 'close');
      if c <= o and minutes < c then
        return true;
      end if;
    end loop;
  end if;
  return false;
end;
$$;

-- ---------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);
create index categories_business_sort_idx on public.categories (business_id, sort_order);
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  category_id uuid,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text check (char_length(description) <= 300),
  price_cents integer not null check (price_cents between 0 and 10000000),
  image_url text check (char_length(image_url) <= 500),
  is_available boolean not null default true,
  daily_limit integer check (daily_limit is null or daily_limit between 1 and 100000),
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (category_id, business_id) references public.categories (id, business_id)
    on delete set null (category_id)
);
create index products_business_sort_idx on public.products (business_id, sort_order);
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

-- choices: [{ "id": "extra", "label": "Extra sambal", "price_delta_cents": 50 }]
create or replace function public.valid_option_choices(p_choices jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_choices) = 'array'
    and jsonb_array_length(p_choices) between 1 and 20
    and not exists (
      select 1 from jsonb_array_elements(p_choices) c
      where jsonb_typeof(c -> 'id') <> 'string'
         or char_length(c ->> 'id') not between 1 and 40
         or jsonb_typeof(c -> 'label') <> 'string'
         or char_length(trim(c ->> 'label')) not between 1 and 60
         or jsonb_typeof(c -> 'price_delta_cents') <> 'number'
         or (c ->> 'price_delta_cents') !~ '^-?[0-9]+$'
         or abs((c ->> 'price_delta_cents')::bigint) > 1000000
    )
    and (select count(distinct c ->> 'id') from jsonb_array_elements(p_choices) c)
        = jsonb_array_length(p_choices);
$$;

create table public.product_options (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  product_id uuid not null,
  group_name text not null check (char_length(trim(group_name)) between 1 and 40),
  choices jsonb not null check (public.valid_option_choices(choices)),
  required boolean not null default false,
  max_choices integer not null default 1 check (max_choices between 1 and 20),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade
);
create index product_options_product_idx on public.product_options (product_id, sort_order);

-- Audit price changes (sensitive: affects what customers pay).
create or replace function public.audit_product_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.price_cents is distinct from old.price_cents then
    perform public.write_audit(new.business_id, 'product.price_changed', 'product', new.id::text,
      jsonb_build_object('name', new.name, 'from', old.price_cents, 'to', new.price_cents));
  end if;
  return new;
end;
$$;
create trigger products_audit_price after update on public.products
  for each row execute function public.audit_product_price();

-- ---------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------
create type public.order_status as enum ('new', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled');
create type public.fulfilment_type as enum ('pickup', 'delivery');

create table public.order_counters (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  last_seq integer not null default 0
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  seq integer not null,
  order_no text not null,
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 80),
  customer_phone text not null check (customer_phone ~ '^\+[1-9][0-9]{6,14}$'),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  item_count integer not null check (item_count > 0),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  currency public.currency_code not null,
  notes text check (char_length(notes) <= 300),
  fulfilment public.fulfilment_type not null,
  address text check (char_length(address) <= 200),
  status public.order_status not null default 'new',
  token text not null unique check (token ~ '^[0-9a-f]{32}$'),
  order_date date not null,
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, seq),
  check (fulfilment = 'pickup' or char_length(trim(coalesce(address, ''))) > 0)
);
create index orders_business_date_idx on public.orders (business_id, order_date desc, created_at desc);
create index orders_business_phone_idx on public.orders (business_id, customer_phone, created_at desc);
create index orders_business_created_idx on public.orders (business_id, created_at desc);
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_status_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index order_status_events_order_idx on public.order_status_events (order_id, created_at);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_options enable row level security;
alter table public.order_counters enable row level security;
alter table public.orders enable row level security;
alter table public.order_status_events enable row level security;

revoke all on public.categories, public.products, public.product_options, public.order_counters,
  public.orders, public.order_status_events from anon;

-- Catalog: members read; owners write.
create policy categories_select on public.categories for select to authenticated
  using (public.is_member(business_id));
create policy categories_owner_insert on public.categories for insert to authenticated
  with check (public.is_owner(business_id));
create policy categories_owner_update on public.categories for update to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
create policy categories_owner_delete on public.categories for delete to authenticated
  using (public.is_owner(business_id));

create policy products_select on public.products for select to authenticated
  using (public.is_member(business_id));
create policy products_owner_insert on public.products for insert to authenticated
  with check (public.is_owner(business_id));
create policy products_owner_update on public.products for update to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
-- Products are archived, never deleted (past orders keep their snapshot anyway).
revoke delete on public.products from authenticated;

create policy product_options_select on public.product_options for select to authenticated
  using (public.is_member(business_id));
create policy product_options_owner_insert on public.product_options for insert to authenticated
  with check (public.is_owner(business_id));
create policy product_options_owner_update on public.product_options for update to authenticated
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
create policy product_options_owner_delete on public.product_options for delete to authenticated
  using (public.is_owner(business_id));

-- Counters are internal.
revoke all on public.order_counters from authenticated;

-- Orders: members read; all writes through functions.
create policy orders_select on public.orders for select to authenticated
  using (public.is_member(business_id));
revoke insert, update, delete on public.orders from authenticated;
-- The public token is only for the customer link; staff never need to read it back.
create policy order_status_events_select on public.order_status_events for select to authenticated
  using (public.is_member(business_id));
revoke insert, update, delete on public.order_status_events from authenticated;

-- ---------------------------------------------------------------------
-- Owner helpers (security invoker: RLS applies)
-- ---------------------------------------------------------------------

-- Create or update a product and replace its option groups atomically.
create or replace function public.save_product(p_business_id uuid, p_product jsonb, p_options jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_product ->> 'id', '')::uuid;
  v_category uuid := nullif(p_product ->> 'category_id', '')::uuid;
begin
  if not public.is_owner(p_business_id) then
    raise exception 'Only owners can edit products' using errcode = '42501';
  end if;

  if v_id is null then
    insert into public.products (business_id, category_id, name, description, price_cents, image_url,
      is_available, daily_limit, sort_order)
    values (
      p_business_id, v_category, trim(p_product ->> 'name'), nullif(trim(p_product ->> 'description'), ''),
      (p_product ->> 'price_cents')::int, nullif(p_product ->> 'image_url', ''),
      coalesce((p_product ->> 'is_available')::boolean, true),
      nullif(p_product ->> 'daily_limit', '')::int,
      coalesce((select max(sort_order) + 1 from public.products where business_id = p_business_id), 0)
    )
    returning id into v_id;
  else
    update public.products set
      category_id = v_category,
      name = trim(p_product ->> 'name'),
      description = nullif(trim(p_product ->> 'description'), ''),
      price_cents = (p_product ->> 'price_cents')::int,
      image_url = nullif(p_product ->> 'image_url', ''),
      is_available = coalesce((p_product ->> 'is_available')::boolean, true),
      daily_limit = nullif(p_product ->> 'daily_limit', '')::int
    where id = v_id and business_id = p_business_id;
    if not found then
      raise exception 'Product not found' using errcode = 'P0002';
    end if;
    delete from public.product_options where product_id = v_id;
  end if;

  insert into public.product_options (business_id, product_id, group_name, choices, required, max_choices, sort_order)
  select p_business_id, v_id, trim(o ->> 'group_name'), o -> 'choices',
    coalesce((o ->> 'required')::boolean, false), coalesce((o ->> 'max_choices')::int, 1), (ord - 1)::int
  from jsonb_array_elements(coalesce(p_options, '[]'::jsonb)) with ordinality as t(o, ord);

  return v_id;
end;
$$;

create or replace function public.reorder_categories(p_business_id uuid, p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.categories c set sort_order = t.ord - 1
  from unnest(p_ids) with ordinality as t(id, ord)
  where c.id = t.id and c.business_id = p_business_id;
$$;

create or replace function public.reorder_products(p_business_id uuid, p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.products p set sort_order = t.ord - 1
  from unnest(p_ids) with ordinality as t(id, ord)
  where p.id = t.id and p.business_id = p_business_id;
$$;

-- Staff and owners can mark a product sold out / available.
create or replace function public.set_product_availability(p_product_id uuid, p_available boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
begin
  select business_id into v_business from public.products where id = p_product_id and archived_at is null;
  if v_business is null or not public.is_member(v_business) then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;
  update public.products set is_available = p_available where id = p_product_id;
end;
$$;

-- Units of a product sold on a business-local date (cancelled orders excluded).
create or replace function public.units_sold(p_business_id uuid, p_product_id uuid, p_date date)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum((item ->> 'quantity')::int), 0)::int
  from public.orders o, jsonb_array_elements(o.items) item
  where o.business_id = p_business_id
    and o.order_date = p_date
    and o.status <> 'cancelled'
    and item ->> 'product_id' = p_product_id::text;
$$;

-- ---------------------------------------------------------------------
-- Public: catalog, place order, order status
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
  v_today := (now() at time zone b.timezone)::date;

  return jsonb_build_object(
    'business', jsonb_build_object(
      'id', b.id, 'name', b.name, 'slug', b.slug, 'category', b.category,
      'whatsapp_number', b.whatsapp_number, 'currency', b.currency, 'timezone', b.timezone,
      'address', b.address, 'logo_url', b.logo_url, 'opening_hours', b.opening_hours,
      'is_open', public.is_open_at(b.opening_hours, now(), b.timezone)
    ),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order, c.created_at)
      from public.categories c
      where c.business_id = b.id
        and exists (select 1 from public.products p where p.category_id = c.id and p.archived_at is null)
    ), '[]'::jsonb),
    'products', coalesce((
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
    ), '[]'::jsonb)
  );
end;
$$;

-- Error messages are stable codes the app maps to friendly text:
-- shop_not_found, shop_closed, rate_limited, busy, invalid:<field>, item_unavailable:<name>,
-- sold_out:<name>, limit_exceeded:<name>:<remaining>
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
  v_name text := trim(coalesce(p_payload ->> 'customer_name', ''));
  v_phone text := coalesce(p_payload ->> 'customer_phone', '');
  v_fulfilment text := coalesce(p_payload ->> 'fulfilment', '');
  v_address text := nullif(trim(coalesce(p_payload ->> 'address', '')), '');
  v_notes text := nullif(trim(coalesce(p_payload ->> 'notes', '')), '');
  v_items jsonb := p_payload -> 'items';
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
  if not public.is_open_at(b.opening_hours, v_now, b.timezone) then
    raise exception 'shop_closed' using errcode = 'P0001';
  end if;
  v_date := (v_now at time zone b.timezone)::date;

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

  -- Lock the products in this order (consistent order avoids deadlocks) so
  -- daily limits cannot be oversold by concurrent checkouts.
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

    -- Every selected option group must belong to this product.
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

  -- Daily limits (all lines of the same product together).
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

  -- Gap-free order number: the counter row is locked until this transaction ends.
  insert into public.order_counters as oc (business_id, last_seq) values (b.id, 1)
  on conflict (business_id) do update set last_seq = oc.last_seq + 1
  returning last_seq into v_seq;
  v_order_no := b.order_prefix || '-' || case when v_seq < 10000 then lpad(v_seq::text, 4, '0') else v_seq::text end;

  insert into public.orders (business_id, seq, order_no, customer_name, customer_phone, items, item_count,
    subtotal_cents, currency, notes, fulfilment, address, token, order_date)
  values (b.id, v_seq, v_order_no, v_name, v_phone, v_snapshot, v_count, v_subtotal, b.currency, v_notes,
    v_fulfilment::public.fulfilment_type, case when v_fulfilment = 'delivery' then v_address end, v_token, v_date)
  returning * into v_order;

  insert into public.order_status_events (order_id, business_id, from_status, to_status, actor_id)
  values (v_order.id, b.id, null, 'new', auth.uid());

  return jsonb_build_object(
    'token', v_order.token, 'order_no', v_order.order_no, 'items', v_order.items,
    'subtotal_cents', v_order.subtotal_cents, 'currency', v_order.currency,
    'customer_name', v_order.customer_name, 'fulfilment', v_order.fulfilment,
    'address', v_order.address, 'notes', v_order.notes,
    'business', jsonb_build_object('name', b.name, 'whatsapp_number', b.whatsapp_number)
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
    'address', o.address, 'notes', o.notes, 'created_at', o.created_at,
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

-- Members change status; every change is recorded.
create or replace function public.change_order_status(p_order_id uuid, p_status public.order_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null or not public.is_member(v_order.business_id) then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if v_order.status = p_status then
    return;
  end if;
  update public.orders set status = p_status, status_changed_at = now() where id = p_order_id;
  insert into public.order_status_events (order_id, business_id, from_status, to_status, actor_id)
  values (p_order_id, v_order.business_id, v_order.status, p_status, auth.uid());
end;
$$;

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
revoke execute on function public.save_product(uuid, jsonb, jsonb), public.reorder_categories(uuid, uuid[]),
  public.reorder_products(uuid, uuid[]), public.set_product_availability(uuid, boolean),
  public.change_order_status(uuid, public.order_status), public.units_sold(uuid, uuid, date)
  from public, anon;
grant execute on function public.save_product(uuid, jsonb, jsonb), public.reorder_categories(uuid, uuid[]),
  public.reorder_products(uuid, uuid[]), public.set_product_availability(uuid, boolean),
  public.change_order_status(uuid, public.order_status)
  to authenticated;
revoke execute on function public.units_sold(uuid, uuid, date) from authenticated;

revoke execute on function public.get_public_catalog(text), public.place_order(text, jsonb),
  public.get_order_by_token(text) from public;
grant execute on function public.get_public_catalog(text), public.place_order(text, jsonb),
  public.get_order_by_token(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Storage: product images. Public read; owners write into <business_id>/...
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy product_images_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images'
    and public.is_owner(public.try_uuid((storage.foldername(name))[1])));
create policy product_images_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_owner(public.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'product-images' and public.is_owner(public.try_uuid((storage.foldername(name))[1])));
create policy product_images_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_owner(public.try_uuid((storage.foldername(name))[1])));

-- ---------------------------------------------------------------------
-- Realtime: new orders and status changes appear live (RLS applies).
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders;
  end if;
end;
$$;
