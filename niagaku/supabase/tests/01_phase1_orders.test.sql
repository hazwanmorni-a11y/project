-- Phase 1: catalog, checkout and orders. Run with: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(63);

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
insert into auth.users (id, email, aud, role) values
  ('a1111111-1111-1111-1111-111111111111', 'p1.owner.a@test.local', 'authenticated', 'authenticated'),
  ('a2222222-2222-2222-2222-222222222222', 'p1.owner.b@test.local', 'authenticated', 'authenticated'),
  ('a3333333-3333-3333-3333-333333333333', 'p1.staff.a@test.local', 'authenticated', 'authenticated');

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
grant all on ids to authenticated, anon;

select pg_temp.login('a1111111-1111-1111-1111-111111111111');
insert into ids values ('a', public.create_business('Kedai Pagi Ali', 'kedai-pagi', 'food', '+6737111111'));
select pg_temp.login('a2222222-2222-2222-2222-222222222222');
insert into ids values ('b', public.create_business('Other Shop', 'other-shop', 'cafe', '+6737222222'));

select pg_temp.admin();
insert into business_members (business_id, user_id, role)
values ((select id from ids where name = 'a'), 'a3333333-3333-3333-3333-333333333333', 'staff');
-- Open all day, every day.
update businesses set opening_hours = (
  select jsonb_object_agg(d, '[{"open":"00:00","close":"12:00"},{"open":"12:00","close":"00:00"}]'::jsonb)
  from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d);

select is((select order_prefix from businesses where slug = 'kedai-pagi'), 'KPA',
  'order prefix defaults to the initials of the name');
select is(public.default_order_prefix('Warung Demo'), 'WD', 'Warung Demo -> WD');
select is(public.default_order_prefix('Kopi'), 'KO', 'single word -> first two letters');

-- ---------------------------------------------------------------------
-- is_open_at (same cases as tests/unit/time.test.ts)
-- ---------------------------------------------------------------------
select is(public.is_open_at('{"mon":[{"open":"07:00","close":"14:00"}]}', '2026-11-30T02:00:00Z', 'Asia/Brunei'),
  true, 'open Monday 10:00 Brunei');
select is(public.is_open_at('{"mon":[{"open":"07:00","close":"14:00"}]}', '2026-11-30T06:00:00Z', 'Asia/Brunei'),
  false, 'close time is exclusive (14:00)');
select is(public.is_open_at('{"sat":[{"open":"18:00","close":"02:00"}]}', '2026-12-05T15:00:00Z', 'Asia/Brunei'),
  true, 'overnight: Saturday 23:00');
select is(public.is_open_at('{"sat":[{"open":"18:00","close":"02:00"}]}', '2026-12-05T17:30:00Z', 'Asia/Brunei'),
  true, 'overnight: Sunday 01:30 counts as Saturday');
select is(public.is_open_at('{"sat":[{"open":"18:00","close":"02:00"}]}', '2026-12-05T18:30:00Z', 'Asia/Brunei'),
  false, 'overnight: Sunday 02:30 closed');
select is(public.is_open_at('{}', '2026-11-30T02:00:00Z', 'Asia/Brunei'), false, 'no hours = closed');

-- ---------------------------------------------------------------------
-- Catalog permissions
-- ---------------------------------------------------------------------
select pg_temp.login('a1111111-1111-1111-1111-111111111111');
insert into categories (business_id, name) values ((select id from ids where name = 'a'), 'Nasi');
insert into ids values ('cat', (select id from categories where name = 'Nasi'));

insert into ids values ('katok', public.save_product(
  (select id from ids where name = 'a'),
  jsonb_build_object('name', 'Nasi Katok', 'price_cents', 150, 'category_id', (select id from ids where name = 'cat')),
  '[{"group_name":"Sambal","required":true,"max_choices":1,"choices":[{"id":"normal","label":"Normal","price_delta_cents":0},{"id":"extra","label":"Extra sambal","price_delta_cents":50}]},
    {"group_name":"Add-ons","required":false,"max_choices":2,"choices":[{"id":"egg","label":"Egg","price_delta_cents":50},{"id":"chicken","label":"Extra chicken","price_delta_cents":100},{"id":"tofu","label":"Tofu","price_delta_cents":30}]}]'::jsonb));
insert into ids values ('teh', public.save_product((select id from ids where name = 'a'),
  '{"name":"Teh Tarik","price_cents":150}', '[]'));
insert into ids values ('limited', public.save_product((select id from ids where name = 'a'),
  '{"name":"Ayam Berempah","price_cents":250,"daily_limit":3}', '[]'));
insert into ids values ('sambal', (select id from product_options where group_name = 'Sambal'));
insert into ids values ('addons', (select id from product_options where group_name = 'Add-ons'));

select is((select count(*)::int from products), 3, 'owner creates products');
select is((select count(*)::int from product_options), 2, 'options saved with the product');
select throws_ok(
  $$ select public.save_product((select id from ids where name = 'a'), '{"name":"X","price_cents":-1}', '[]') $$,
  '23514', null, 'negative prices are rejected'
);
select throws_ok(
  $$ select public.save_product((select id from ids where name = 'a'), '{"name":"Bad","price_cents":100}',
     '[{"group_name":"G","choices":[{"id":"x","label":"","price_delta_cents":0}]}]') $$,
  '23514', null, 'malformed option choices are rejected'
);

select pg_temp.login('a3333333-3333-3333-3333-333333333333');
select is((select count(*)::int from products), 3, 'staff can see products');
select throws_ok(
  $$ select public.save_product((select id from ids where name = 'a'), '{"name":"Staff","price_cents":1}', '[]') $$,
  '42501', null, 'staff cannot create products'
);
update products set price_cents = 1 where id = (select id from ids where name = 'katok');
select is((select price_cents from products where id = (select id from ids where name = 'katok')), 150,
  'staff cannot change prices');
select lives_ok(
  $$ select public.set_product_availability((select id from ids where name = 'teh'), false) $$,
  'staff can mark a product sold out'
);
select is((select is_available from products where id = (select id from ids where name = 'teh')), false,
  'sold-out flag saved');
select throws_ok(
  $$ delete from products where id = (select id from ids where name = 'teh') $$,
  '42501', null, 'products cannot be deleted (archive instead)'
);

select pg_temp.login('a2222222-2222-2222-2222-222222222222');
select is((select count(*)::int from products), 0, 'other owners cannot see products');
select is((select count(*)::int from categories), 0, 'other owners cannot see categories');
select throws_ok(
  $$ select public.set_product_availability((select id from ids where name = 'katok'), false) $$,
  'P0002', null, 'other owners cannot toggle availability'
);
select throws_ok(
  $$ select public.save_product((select id from ids where name = 'a'), '{"name":"X","price_cents":1}', '[]') $$,
  '42501', null, 'other owners cannot add products'
);

-- ---------------------------------------------------------------------
-- Public catalog and checkout (anonymous)
-- ---------------------------------------------------------------------
select pg_temp.anon();
select throws_ok($$ select * from products $$, '42501', null, 'anon cannot read products table');
select throws_ok($$ select * from orders $$, '42501', null, 'anon cannot read orders table');

select is(jsonb_array_length(public.get_public_catalog('kedai-pagi') -> 'products'), 3,
  'public catalog lists products');
select is((select (p ->> 'sold_out')::boolean from jsonb_array_elements(public.get_public_catalog('kedai-pagi') -> 'products') p
  where p ->> 'name' = 'Teh Tarik'), true, 'sold-out product is flagged in the catalog');
select ok(public.get_public_catalog('nope') is null, 'unknown shop returns null');

create or replace function pg_temp.payload(p_items jsonb, p_phone text default '+6738000001',
  p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('customer_name', 'Ali', 'customer_phone', p_phone, 'fulfilment', 'pickup',
    'notes', 'Kurang pedas', 'items', p_items) || p_extra;
$$;
create or replace function pg_temp.katok(p_qty int, p_choices jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('product_id', (select id from ids where name = 'katok'),
    'quantity', p_qty, 'options', p_choices));
$$;

create temp table placed (n int primary key, result jsonb) on commit drop;
grant all on placed to anon, authenticated;

-- 2 x Nasi Katok with extra sambal; client also sends a fake price that must be ignored.
insert into placed values (1, public.place_order('kedai-pagi', pg_temp.payload(
  jsonb_build_array(jsonb_build_object('product_id', (select id from ids where name = 'katok'), 'quantity', 2,
    'price_cents', 1, 'unit_price_cents', 1,
    'options', jsonb_build_array(jsonb_build_object('option_id', (select id from ids where name = 'sambal'), 'choice_ids', '["extra"]'::jsonb))))
)));
select is((select result ->> 'order_no' from placed where n = 1), 'KPA-0001', 'first order number is KPA-0001');
select is((select (result ->> 'subtotal_cents')::int from placed where n = 1), 400,
  'server prices 2 x (1.50 + 0.50) = 4.00, ignoring client prices');
select is((select result -> 'items' -> 0 -> 'options' -> 0 ->> 'choice' from placed where n = 1), 'Extra sambal',
  'chosen option is in the snapshot');
select ok((select result ->> 'token' from placed where n = 1) ~ '^[0-9a-f]{32}$', 'order token is 32 hex chars');

insert into placed values (2, public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1,
  jsonb_build_array(jsonb_build_object('option_id', (select id from ids where name = 'sambal'), 'choice_ids', '["normal"]'::jsonb),
                    jsonb_build_object('option_id', (select id from ids where name = 'addons'), 'choice_ids', '["egg","chicken"]'::jsonb))))));
select is((select result ->> 'order_no' from placed where n = 2), 'KPA-0002', 'order numbers are sequential');
select is((select (result ->> 'subtotal_cents')::int from placed where n = 2), 300, 'multiple add-ons are priced');

select throws_like(
  $$ select public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1, '[]'))) $$,
  'invalid:options', 'required option missing is rejected'
);
select throws_like(
  format($$ select public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1,
    '[{"option_id":"%s","choice_ids":["gold"]}]'))) $$, (select id from ids where name = 'sambal')),
  'invalid:options', 'unknown choice is rejected'
);
select throws_like(
  format($$ select public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1,
    '[{"option_id":"%s","choice_ids":["normal"]},{"option_id":"%s","choice_ids":["egg","chicken","tofu"]}]'))) $$,
    (select id from ids where name = 'sambal'), (select id from ids where name = 'addons')),
  'invalid:options', 'too many choices are rejected'
);
select throws_like(
  format($$ select public.place_order('kedai-pagi', pg_temp.payload('[{"product_id":"%s","quantity":1}]')) $$,
    (select id from ids where name = 'teh')),
  'sold_out:Teh Tarik', 'sold-out product cannot be ordered'
);
select throws_like(
  format($$ select public.place_order('kedai-pagi', pg_temp.payload('[{"product_id":"%s","quantity":0}]')) $$,
    (select id from ids where name = 'limited')),
  'invalid:quantity', 'zero quantity is rejected'
);
select throws_like(
  format($$ select public.place_order('other-shop', pg_temp.payload('[{"product_id":"%s","quantity":1}]')) $$,
    (select id from ids where name = 'limited')),
  'invalid:items', 'products from another shop cannot be ordered'
);
select throws_like(
  format($$ select public.place_order('kedai-pagi', pg_temp.payload('[{"product_id":"%s","quantity":1}]', '7123456')) $$,
    (select id from ids where name = 'limited')),
  'invalid:customer_phone', 'non-E.164 phone is rejected'
);
select throws_like(
  format($$ select public.place_order('kedai-pagi', pg_temp.payload('[{"product_id":"%s","quantity":1}]',
    '+6738000002', '{"fulfilment":"delivery"}')) $$, (select id from ids where name = 'limited')),
  'invalid:address', 'delivery needs an address'
);

-- Daily limit 3.
insert into placed values (3, public.place_order('kedai-pagi', pg_temp.payload(
  jsonb_build_array(jsonb_build_object('product_id', (select id from ids where name = 'limited'), 'quantity', 2)), '+6738000003')));
select throws_like(
  format($$ select public.place_order('kedai-pagi', pg_temp.payload('[{"product_id":"%s","quantity":2}]', '+6738000004')) $$,
    (select id from ids where name = 'limited')),
  'limit_exceeded:Ayam Berempah:1', 'daily limit cannot be exceeded'
);
select is((select (p ->> 'remaining')::int from jsonb_array_elements(public.get_public_catalog('kedai-pagi') -> 'products') p
  where p ->> 'name' = 'Ayam Berempah'), 1, 'catalog shows remaining units');
insert into placed values (4, public.place_order('kedai-pagi', pg_temp.payload(
  jsonb_build_array(jsonb_build_object('product_id', (select id from ids where name = 'limited'), 'quantity', 1)), '+6738000005')));
select throws_like(
  format($$ select public.place_order('kedai-pagi', pg_temp.payload('[{"product_id":"%s","quantity":1}]', '+6738000006')) $$,
    (select id from ids where name = 'limited')),
  'sold_out:Ayam Berempah', 'product is sold out when the daily limit is reached'
);

-- Rate limit: 5 orders per phone per 10 minutes (orders 1 and 2 used +6738000001).
insert into placed values (5, public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1,
  jsonb_build_array(jsonb_build_object('option_id', (select id from ids where name = 'sambal'), 'choice_ids', '["normal"]'::jsonb))))));
insert into placed values (6, public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1,
  jsonb_build_array(jsonb_build_object('option_id', (select id from ids where name = 'sambal'), 'choice_ids', '["normal"]'::jsonb))))));
insert into placed values (7, public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1,
  jsonb_build_array(jsonb_build_object('option_id', (select id from ids where name = 'sambal'), 'choice_ids', '["normal"]'::jsonb))))));
select throws_like(
  $$ select public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1,
    jsonb_build_array(jsonb_build_object('option_id', (select id from ids where name = 'sambal'), 'choice_ids', '["normal"]'::jsonb))))) $$,
  'rate_limited', 'sixth order from the same phone within 10 minutes is rejected'
);
select is((select string_agg(result ->> 'order_no', ',' order by n) from placed),
  'KPA-0001,KPA-0002,KPA-0003,KPA-0004,KPA-0005,KPA-0006,KPA-0007',
  'failed checkouts do not use up order numbers (no gaps)');

-- Status page by token.
select is(public.get_order_by_token((select result ->> 'token' from placed where n = 1)) ->> 'status', 'new',
  'status page reads the order by token');
select ok(public.get_order_by_token('0123456789abcdef0123456789abcdef') is null, 'wrong token returns nothing');
select ok(public.get_order_by_token((select result ->> 'token' from placed where n = 1)) -> 'customer_phone' is null,
  'status page does not expose the phone number');
select throws_ok(
  $$ select public.change_order_status((select id from ids where name = 'katok'), 'ready') $$,
  '42501', null, 'anon cannot change order status'
);

-- Closed shop.
select pg_temp.admin();
update businesses set opening_hours = '{}' where slug = 'kedai-pagi';
select pg_temp.anon();
select throws_like(
  $$ select public.place_order('kedai-pagi', pg_temp.payload(pg_temp.katok(1, '[]'), '+6738000009')) $$,
  'shop_closed', 'orders are rejected while the shop is closed'
);

-- ---------------------------------------------------------------------
-- Admin: orders, status changes, snapshots
-- ---------------------------------------------------------------------
select pg_temp.login('a3333333-3333-3333-3333-333333333333');
select is((select count(*)::int from orders), 7, 'staff sees the orders');
select lives_ok(
  $$ select public.change_order_status((select id from orders where order_no = 'KPA-0001'), 'ready') $$,
  'staff can change order status'
);
select is((select count(*)::int from order_status_events e join orders o on o.id = e.order_id
  where o.order_no = 'KPA-0001'), 2, 'status change is recorded as an event');
select throws_ok(
  $$ update orders set subtotal_cents = 0 $$, '42501', null, 'orders cannot be edited directly'
);

select pg_temp.login('a2222222-2222-2222-2222-222222222222');
select is((select count(*)::int from orders), 0, 'other owners cannot see orders');
select throws_ok(
  $$ select public.change_order_status((select o.id from orders o limit 1), 'cancelled') $$,
  'P0002', null, 'other owners cannot change order status'
);

-- Price change does not alter past orders; it is audited.
select pg_temp.login('a1111111-1111-1111-1111-111111111111');
select public.save_product((select id from ids where name = 'a'),
  jsonb_build_object('id', (select id from ids where name = 'katok'), 'name', 'Nasi Katok', 'price_cents', 200), '[]');
select is((select (items -> 0 ->> 'base_price_cents')::int from orders where order_no = 'KPA-0001'), 150,
  'past order keeps the old base price after a price change');
select is((select subtotal_cents from orders where order_no = 'KPA-0001'), 400, 'past order total unchanged');
select ok(exists (select 1 from audit_log where action = 'product.price_changed'), 'price change is audited');

-- Product images: owners write only into their own business folder.
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, owner_id) values ('product-images', '%s/p1.webp', auth.uid()::text) $$,
    (select id from ids where name = 'a')),
  'owner can upload a product image into their business folder'
);
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name, owner_id) values ('product-images', '%s/p1.webp', auth.uid()::text) $$,
    (select id from ids where name = 'b')),
  '42501', null, 'owner cannot upload into another business folder'
);

select * from finish();
rollback;
