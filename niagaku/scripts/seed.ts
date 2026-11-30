/**
 * Seed demo data: "Warung Demo", a nasi katok seller in Kuala Belait.
 * Idempotent: safe to run many times. Uses the SECRET key, so run it only from
 * your machine or CI, never in the browser.
 *
 *   pnpm seed
 *
 * Seeds the business, an owner and a staff member (Phase 0), the menu with
 * options plus sample orders for today and yesterday (Phase 1), pickup slots,
 * a closed date and pre-orders, and a second demo business "Gunting Demo"
 * (barber) with services, working hours and bookings (Phase 2).
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";
import { addDays, localDateString, localToInstant } from "../src/lib/schedule/dates";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (see .env.example).");
  process.exit(1);
}

const admin = createClient<Database>(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const DEMO = {
  slug: "warung-demo",
  owner: { email: "owner@warungdemo.test", name: "Hajah Siti (Demo Owner)" },
  staff: { email: "staff@warungdemo.test", name: "Ali (Demo Staff)" },
};

async function ensureUser(email: string, fullName: string): Promise<string> {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === email);
    if (found) return found.id;
    if (data.users.length < 200) break;
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  return data.user.id;
}

async function main() {
  const ownerId = await ensureUser(DEMO.owner.email, DEMO.owner.name);
  const staffId = await ensureUser(DEMO.staff.email, DEMO.staff.name);

  await admin.from("profiles").upsert([
    { id: ownerId, full_name: DEMO.owner.name },
    { id: staffId, full_name: DEMO.staff.name },
  ]);

  const business = {
    name: "Warung Demo",
    slug: DEMO.slug,
    category: "food" as const,
    whatsapp_number: "+6737123456",
    order_prefix: "WD",
    currency: "BND" as const,
    timezone: "Asia/Brunei",
    address: "Jalan Pretty, Kuala Belait, Brunei",
    is_public: true,
    created_by: ownerId,
    opening_hours: {
      mon: [{ open: "07:00", close: "22:00" }],
      tue: [{ open: "07:00", close: "22:00" }],
      wed: [{ open: "07:00", close: "22:00" }],
      thu: [{ open: "07:00", close: "22:00" }],
      fri: [{ open: "14:00", close: "22:00" }],
      sat: [{ open: "07:00", close: "23:00" }],
      sun: [{ open: "07:00", close: "23:00" }],
    },
  };

  const { data: saved, error } = await admin
    .from("businesses")
    .upsert(business, { onConflict: "slug" })
    .select("id")
    .single();
  if (error || !saved) throw error ?? new Error("Business upsert failed");

  const { error: memberError } = await admin.from("business_members").upsert(
    [
      { business_id: saved.id, user_id: ownerId, role: "owner" },
      { business_id: saved.id, user_id: staffId, role: "staff" },
    ],
    { onConflict: "business_id,user_id" },
  );
  if (memberError) throw memberError;

  await seedMenu(saved.id);
  await seedOrders(saved.id, ownerId);
  await seedPickupSlots(saved.id);
  const gunting = await seedGunting(ownerId);

  console.log(`Seeded Warung Demo (${saved.id})`);
  console.log(`  Public page: /b/${DEMO.slug}`);
  console.log(`  Owner: ${DEMO.owner.email}   Staff: ${DEMO.staff.email}  (sign in with magic link)`);
  console.log(`Seeded Gunting Demo (${gunting}) — barber with appointments`);
  console.log(`  Public page: /b/gunting-demo   Barbers: ${BARBERS.map((b) => b.email).join(", ")}`);
}

// ---------------------------------------------------------------------------
// Phase 1: menu and orders
// ---------------------------------------------------------------------------
type SeedOption = {
  group_name: string;
  required: boolean;
  max_choices: number;
  choices: { id: string; label: string; price_delta_cents: number }[];
};
type SeedProduct = {
  name: string;
  description?: string;
  price_cents: number;
  daily_limit?: number;
  is_available?: boolean;
  options?: SeedOption[];
};

const SAMBAL: SeedOption = {
  group_name: "Sambal",
  required: true,
  max_choices: 1,
  choices: [
    { id: "normal", label: "Normal", price_delta_cents: 0 },
    { id: "extra", label: "Extra sambal", price_delta_cents: 50 },
    { id: "none", label: "No sambal", price_delta_cents: 0 },
  ],
};

const MENU: { category: string; products: SeedProduct[] }[] = [
  {
    category: "Nasi Katok",
    products: [
      {
        name: "Nasi Katok Ayam",
        description: "Rice, fried chicken and our house sambal.",
        price_cents: 150,
        options: [
          SAMBAL,
          {
            group_name: "Add-ons",
            required: false,
            max_choices: 2,
            choices: [
              { id: "egg", label: "Fried egg", price_delta_cents: 50 },
              { id: "chicken", label: "Extra chicken", price_delta_cents: 100 },
            ],
          },
        ],
      },
      {
        name: "Nasi Katok Ayam Berempah",
        description: "Spiced fried chicken. Limited each day.",
        price_cents: 250,
        daily_limit: 30,
        options: [SAMBAL],
      },
      {
        name: "Nasi Katok Daging",
        description: "Beef rendang.",
        price_cents: 300,
        is_available: false,
        options: [SAMBAL],
      },
    ],
  },
  {
    category: "Lauk Tambahan",
    products: [
      { name: "Telur Dadar", price_cents: 50 },
      { name: "Ayam Goreng (1 piece)", price_cents: 120 },
    ],
  },
  {
    category: "Minuman",
    products: [
      {
        name: "Teh Tarik",
        price_cents: 150,
        options: [
          {
            group_name: "Temperature",
            required: true,
            max_choices: 1,
            choices: [
              { id: "hot", label: "Hot", price_delta_cents: 0 },
              { id: "iced", label: "Iced", price_delta_cents: 30 },
            ],
          },
        ],
      },
      { name: "Kopi O", price_cents: 100 },
      { name: "Air Mineral", price_cents: 60 },
    ],
  },
];

async function seedMenu(businessId: string) {
  const { count } = await admin
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId);
  if (count && count > 0) return;

  let productSort = 0;
  for (const [ci, group] of MENU.entries()) {
    const { data: category, error } = await admin
      .from("categories")
      .insert({ business_id: businessId, name: group.category, sort_order: ci })
      .select("id")
      .single();
    if (error || !category) throw error;
    for (const p of group.products) {
      const { data: product, error: pe } = await admin
        .from("products")
        .insert({
          business_id: businessId,
          category_id: category.id,
          name: p.name,
          description: p.description ?? null,
          price_cents: p.price_cents,
          daily_limit: p.daily_limit ?? null,
          is_available: p.is_available ?? true,
          sort_order: productSort++,
        })
        .select("id")
        .single();
      if (pe || !product) throw pe;
      if (p.options?.length) {
        const { error: oe } = await admin.from("product_options").insert(
          p.options.map((o, i) => ({
            ...o,
            business_id: businessId,
            product_id: product.id,
            sort_order: i,
          })),
        );
        if (oe) throw oe;
      }
    }
  }
}

function localDate(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Brunei" }).format(d); // YYYY-MM-DD
}

async function seedOrders(businessId: string, ownerId: string) {
  const { count } = await admin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId);
  if (count && count > 0) return;

  const { data: products } = await admin
    .from("products")
    .select("id, name, price_cents")
    .eq("business_id", businessId);
  const byName = new Map((products ?? []).map((p) => [p.name, p]));
  const item = (
    name: string,
    quantity: number,
    options: { group: string; choice: string; price_delta_cents: number }[] = [],
  ) => {
    const p = byName.get(name)!;
    const unit = p.price_cents + options.reduce((n, o) => n + o.price_delta_cents, 0);
    return {
      product_id: p.id,
      name,
      quantity,
      base_price_cents: p.price_cents,
      unit_price_cents: unit,
      options,
      line_total_cents: unit * quantity,
    };
  };
  const extra = { group: "Sambal", choice: "Extra sambal", price_delta_cents: 50 };
  const normal = { group: "Sambal", choice: "Normal", price_delta_cents: 0 };
  const iced = { group: "Temperature", choice: "Iced", price_delta_cents: 30 };

  const orders = [
    {
      day: -1,
      status: "completed",
      name: "Hjh Aminah",
      phone: "+6738111001",
      fulfilment: "pickup",
      items: [item("Nasi Katok Ayam", 3, [normal]), item("Teh Tarik", 3, [iced])],
    },
    {
      day: -1,
      status: "cancelled",
      name: "Ahmad",
      phone: "+6738111002",
      fulfilment: "pickup",
      items: [item("Nasi Katok Ayam Berempah", 2, [normal])],
    },
    {
      day: 0,
      status: "completed",
      name: "Siti",
      phone: "+6738111003",
      fulfilment: "pickup",
      items: [item("Nasi Katok Ayam", 2, [extra]), item("Kopi O", 1)],
    },
    {
      day: 0,
      status: "ready",
      name: "Mei Ling",
      phone: "+6738111004",
      fulfilment: "delivery",
      address: "Lot 12, Jalan Pretty, Kuala Belait",
      items: [item("Nasi Katok Ayam Berempah", 4, [extra]), item("Air Mineral", 4)],
    },
    {
      day: 0,
      status: "preparing",
      name: "Rahman",
      phone: "+6738111005",
      fulfilment: "pickup",
      items: [item("Nasi Katok Ayam", 1, [normal]), item("Telur Dadar", 1)],
      notes: "Kurang pedas",
    },
    {
      day: 0,
      status: "new",
      name: "Ali",
      phone: "+6738111006",
      fulfilment: "pickup",
      items: [item("Nasi Katok Ayam", 2, [extra])],
    },
  ] as const;

  let seq = 0;
  for (const o of orders) {
    seq++;
    const items = o.items.map((i) => ({ ...i }));
    const created = new Date(Date.now() + o.day * 86_400_000 - (orders.length - seq) * 600_000).toISOString();
    const { data: order, error } = await admin
      .from("orders")
      .insert({
        business_id: businessId,
        seq,
        order_no: `WD-${String(seq).padStart(4, "0")}`,
        customer_name: o.name,
        customer_phone: o.phone,
        items,
        item_count: items.reduce((n, i) => n + i.quantity, 0),
        subtotal_cents: items.reduce((n, i) => n + i.line_total_cents, 0),
        currency: "BND",
        notes: "notes" in o ? o.notes : null,
        fulfilment: o.fulfilment,
        address: "address" in o ? o.address : null,
        status: o.status,
        token: [...crypto.getRandomValues(new Uint8Array(16))]
          .map((b) => b.toString(16).padStart(2, "0"))
          .join(""),
        order_date: localDate(o.day),
        created_at: created,
        status_changed_at: created,
      })
      .select("id")
      .single();
    if (error || !order) throw error;
    await admin.from("order_status_events").insert([
      {
        order_id: order.id,
        business_id: businessId,
        from_status: null,
        to_status: "new",
        created_at: created,
      },
      ...(o.status !== "new"
        ? [
            {
              order_id: order.id,
              business_id: businessId,
              from_status: "new" as const,
              to_status: o.status,
              actor_id: ownerId,
              created_at: created,
            },
          ]
        : []),
    ]);
  }
  await admin.from("order_counters").upsert({ business_id: businessId, last_seq: seq });
}

// ---------------------------------------------------------------------------
// Phase 2: pickup slots and pre-orders (Warung Demo), appointments (Gunting Demo)
// ---------------------------------------------------------------------------
const TZ = "Asia/Brunei";
const randomToken = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function seedPickupSlots(businessId: string) {
  const { count } = await admin
    .from("slot_rules")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId);
  if (count && count > 0) return;
  // Lunch pickups every 30 minutes, 8 orders per slot, every day except Friday.
  await admin.from("slot_rules").insert(
    [1, 2, 3, 4, 6, 7].map((weekday) => ({
      business_id: businessId,
      weekday,
      start_time: "11:00",
      end_time: "14:00",
      slot_minutes: 30,
      max_orders_per_slot: 8,
      lead_minutes: 30,
    })),
  );
  await admin
    .from("blackout_dates")
    .upsert(
      { business_id: businessId, date: "2027-03-10", reason: "Hari Raya Aidilfitri (example)" },
      { onConflict: "business_id,date" },
    );

  // Two pre-orders for tomorrow lunchtime.
  const tomorrow = addDays(localDateString(new Date(), TZ), 1);
  const { data: last } = await admin
    .from("order_counters")
    .select("last_seq")
    .eq("business_id", businessId)
    .maybeSingle();
  const { data: katok } = await admin
    .from("products")
    .select("id, price_cents")
    .eq("business_id", businessId)
    .eq("name", "Nasi Katok Ayam")
    .single();
  if (!katok) return;
  let seq = last?.last_seq ?? 0;
  for (const [name, phone, time, qty] of [
    ["Pg. Hafiz", "+6738111101", "12:00", 10],
    ["Office Lunch (Ms Lim)", "+6738111102", "12:30", 15],
  ] as const) {
    seq++;
    const item = {
      product_id: katok.id,
      name: "Nasi Katok Ayam",
      quantity: qty,
      base_price_cents: katok.price_cents,
      unit_price_cents: katok.price_cents,
      options: [{ group: "Sambal", choice: "Normal", price_delta_cents: 0 }],
      line_total_cents: katok.price_cents * qty,
    };
    await admin.from("orders").insert({
      business_id: businessId,
      seq,
      order_no: `WD-${String(seq).padStart(4, "0")}`,
      customer_name: name,
      customer_phone: phone,
      items: [item],
      item_count: qty,
      subtotal_cents: item.line_total_cents,
      currency: "BND",
      fulfilment: "pickup",
      status: "confirmed",
      token: randomToken(),
      order_date: tomorrow,
      scheduled_for: localToInstant(tomorrow, time, TZ).toISOString(),
    });
  }
  await admin.from("order_counters").upsert({ business_id: businessId, last_seq: seq });
}

const BARBERS = [
  {
    email: "rizal@guntingdemo.test",
    name: "Rizal (Demo Barber)",
    days: [1, 2, 3, 4, 5, 6],
    from: "10:00",
    to: "18:00",
  },
  {
    email: "hakim@guntingdemo.test",
    name: "Hakim (Demo Barber)",
    days: [2, 3, 4, 5, 6],
    from: "12:00",
    to: "21:00",
  },
];

async function seedGunting(ownerId: string): Promise<string> {
  const hours = Object.fromEntries(
    ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [
      d,
      d === "sun" ? [] : [{ open: "10:00", close: "21:00" }],
    ]),
  );
  const { data: biz, error } = await admin
    .from("businesses")
    .upsert(
      {
        name: "Gunting Demo",
        slug: "gunting-demo",
        category: "barber_salon",
        whatsapp_number: "+6737654321",
        order_prefix: "GD",
        currency: "BND",
        timezone: TZ,
        address: "Jalan Bunga Raya, Kuala Belait, Brunei",
        is_public: true,
        created_by: ownerId,
        opening_hours: hours,
        mode: "appointments",
        booking_lead_minutes: 30,
        booking_step_minutes: 15,
      },
      { onConflict: "slug" },
    )
    .select("id")
    .single();
  if (error || !biz) throw error;

  const barberIds: string[] = [];
  for (const b of BARBERS) barberIds.push(await ensureUser(b.email, b.name));
  await admin.from("profiles").upsert(BARBERS.map((b, i) => ({ id: barberIds[i], full_name: b.name })));
  await admin
    .from("business_members")
    .upsert(
      [
        { business_id: biz.id, user_id: ownerId, role: "owner" as const },
        ...barberIds.map((id) => ({ business_id: biz.id, user_id: id, role: "staff" as const })),
      ],
      { onConflict: "business_id,user_id" },
    );

  const { count: serviceCount } = await admin
    .from("services")
    .select("id", { count: "exact", head: true })
    .eq("business_id", biz.id);
  if (!serviceCount) {
    await admin.from("services").insert([
      {
        business_id: biz.id,
        name: "Haircut",
        duration_minutes: 30,
        buffer_minutes: 10,
        price_cents: 800,
        sort_order: 0,
      },
      {
        business_id: biz.id,
        name: "Haircut + Beard",
        duration_minutes: 45,
        buffer_minutes: 10,
        price_cents: 1200,
        sort_order: 1,
        description: "Cut, beard trim and hot towel.",
      },
      {
        business_id: biz.id,
        name: "Kids Haircut",
        duration_minutes: 20,
        buffer_minutes: 5,
        price_cents: 500,
        sort_order: 2,
        description: "Under 12.",
      },
    ]);
  }
  const { count: hoursCount } = await admin
    .from("staff_availability")
    .select("id", { count: "exact", head: true })
    .eq("business_id", biz.id);
  if (!hoursCount) {
    await admin.from("staff_availability").insert(
      BARBERS.flatMap((b, i) =>
        b.days.map((weekday) => ({
          business_id: biz.id,
          user_id: barberIds[i],
          weekday,
          start_time: b.from,
          end_time: b.to,
        })),
      ),
    );
  }

  const { count: bookingCount } = await admin
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("business_id", biz.id);
  if (!bookingCount) {
    const { data: services } = await admin.from("services").select("*").eq("business_id", biz.id);
    const svc = (name: string) => services!.find((s) => s.name === name)!;
    const today = localDateString(new Date(), TZ);
    const tomorrow = addDays(today, 1);
    const plan = [
      { day: today, time: "10:00", barber: 0, service: "Haircut", name: "Awang", status: "completed" },
      {
        day: today,
        time: "11:00",
        barber: 0,
        service: "Haircut + Beard",
        name: "Dayang Nur",
        status: "no_show",
      },
      { day: today, time: "15:00", barber: 0, service: "Haircut", name: "Haji Osman", status: "confirmed" },
      {
        day: today,
        time: "17:00",
        barber: 1,
        service: "Kids Haircut",
        name: "Adik Irfan",
        status: "confirmed",
      },
      { day: tomorrow, time: "10:30", barber: 0, service: "Haircut", name: "Ah Kow", status: "pending" },
      {
        day: tomorrow,
        time: "14:00",
        barber: 1,
        service: "Haircut + Beard",
        name: "Faizal",
        status: "pending",
      },
    ] as const;
    let seq = 0;
    for (const [i, p] of plan.entries()) {
      seq++;
      const s = svc(p.service);
      const start = localToInstant(p.day, p.time, TZ);
      const end = new Date(start.getTime() + s.duration_minutes * 60_000);
      const { error: be } = await admin.from("bookings").insert({
        business_id: biz.id,
        seq,
        booking_no: `GD-B${String(seq).padStart(4, "0")}`,
        service_id: s.id,
        service_name: s.name,
        duration_minutes: s.duration_minutes,
        buffer_minutes: s.buffer_minutes,
        price_cents: s.price_cents,
        currency: "BND",
        member_id: barberIds[p.barber],
        customer_name: p.name,
        customer_phone: `+67382220${String(i + 1).padStart(2, "0")}`,
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        blocked_until: new Date(end.getTime() + s.buffer_minutes * 60_000).toISOString(),
        booking_date: p.day,
        status: p.status,
        token: randomToken(),
        source: "online",
      });
      if (be) throw be;
    }
    await admin.from("booking_counters").upsert({ business_id: biz.id, last_seq: seq });
  }
  return biz.id;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
