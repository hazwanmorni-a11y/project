/**
 * Seed demo data: "Warung Demo", a nasi katok seller in Kuala Belait.
 * Idempotent: safe to run many times. Uses the SECRET key, so run it only from
 * your machine or CI, never in the browser.
 *
 *   pnpm seed
 *
 * Seeds the business, an owner and a staff member (Phase 0), and the menu with
 * options plus sample orders for today and yesterday (Phase 1).
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";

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

  console.log(`Seeded Warung Demo (${saved.id})`);
  console.log(`  Public page: /b/${DEMO.slug}`);
  console.log(`  Owner: ${DEMO.owner.email}   Staff: ${DEMO.staff.email}  (sign in with magic link)`);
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

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
