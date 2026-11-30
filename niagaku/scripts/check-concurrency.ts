/**
 * Concurrency check for checkout (run against local Supabase after `pnpm seed`):
 *   pnpm test:concurrency
 * Fires many simultaneous anonymous checkouts and verifies that
 *   1. a product with daily limit 5 sells exactly 5 (never oversold), and
 *   2. order numbers stay unique and gap-free (CT-0001..CT-0005).
 * Uses a temporary shop that is deleted afterwards.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const anon = () =>
  createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

const ALWAYS_OPEN = Object.fromEntries(
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [
    d,
    [
      { open: "00:00", close: "12:00" },
      { open: "12:00", close: "00:00" },
    ],
  ]),
);

async function main() {
  // Throwaway shop so demo data stays clean; deleted (with its orders) at the end.
  const slug = `concurrency-${Date.now().toString(36)}`;
  const { data: business, error } = await admin
    .from("businesses")
    .insert({
      name: "Concurrency Test",
      slug,
      category: "food",
      whatsapp_number: "+6737000000",
      order_prefix: "CT",
      opening_hours: ALWAYS_OPEN,
    })
    .select("id")
    .single();
  if (error || !business) throw error ?? new Error("Could not create test shop");

  const { data: product } = await admin
    .from("products")
    .insert({ business_id: business.id, name: "Limited item", price_cents: 100, daily_limit: 5 })
    .select("id")
    .single();

  const attempts = 25;
  const results = await Promise.all(
    Array.from({ length: attempts }, (_, i) =>
      anon().rpc("place_order", {
        p_slug: slug,
        p_payload: {
          customer_name: `Load ${i}`,
          customer_phone: `+67389${String(10000 + i).padStart(5, "0")}`,
          fulfilment: "pickup",
          items: [{ product_id: product!.id, quantity: 1, options: [] }],
        },
      }),
    ),
  );

  const ok = results.filter((r) => !r.error);
  const soldOut = results.filter((r) => r.error?.message.startsWith("sold_out"));
  const other = results.filter((r) => r.error && !r.error.message.startsWith("sold_out"));

  const { data: seqs } = await admin.from("orders").select("seq").eq("business_id", business.id).order("seq");
  await admin.from("businesses").delete().eq("id", business.id);
  const numbers = (seqs ?? []).map((s) => s.seq);
  const gapFree = numbers.every((n, i) => n === i + 1);
  const unique = new Set(numbers).size === numbers.length;

  console.log(
    `attempts=${attempts} succeeded=${ok.length} sold_out=${soldOut.length} other_errors=${other.length}`,
  );
  console.log(`orders=${numbers.length} unique=${unique} gap_free=${gapFree}`);
  if (other.length) console.log(other.map((r) => r.error?.message));
  if (ok.length !== 5 || soldOut.length !== attempts - 5 || !gapFree || !unique) {
    console.error("FAIL");
    process.exit(1);
  }
  await bookingRace();
  await slotRace();
  console.log("PASS");
}

/** 20 customers try to book the same barber at the same time: exactly one wins. */
async function bookingRace() {
  const slug = `race-${Date.now().toString(36)}`;
  const email = `${slug}@race.test`;
  const { data: user } = await admin.auth.admin.createUser({ email, email_confirm: true });
  const { data: biz } = await admin
    .from("businesses")
    .insert({
      name: "Race Test",
      slug,
      category: "barber_salon",
      whatsapp_number: "+6737000001",
      mode: "appointments",
    })
    .select("id")
    .single();
  try {
    await admin
      .from("business_members")
      .insert({ business_id: biz!.id, user_id: user.user!.id, role: "owner" });
    await admin.from("staff_availability").insert(
      [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
        business_id: biz!.id,
        user_id: user.user!.id,
        weekday,
        start_time: "09:00",
        end_time: "17:00",
      })),
    );
    const { data: service } = await admin
      .from("services")
      .insert({ business_id: biz!.id, name: "Cut", duration_minutes: 30, price_cents: 800 })
      .select("id")
      .single();
    const day = new Date(Date.now() + 3 * 86_400_000);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Brunei" }).format(day);
    const start = new Date(`${date}T10:00:00+08:00`).toISOString();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        anon().rpc("create_booking", {
          p_slug: slug,
          p_payload: {
            service_id: service!.id,
            start_at: start,
            customer_name: `Racer ${i}`,
            customer_phone: `+67388${String(10000 + i).padStart(5, "0")}`,
          },
        }),
      ),
    );
    const won = results.filter((r) => !r.error).length;
    const taken = results.filter((r) => r.error?.message === "slot_taken").length;
    console.log(`booking race: attempts=20 won=${won} slot_taken=${taken}`);
    if (won !== 1 || taken !== 19) throw new Error("FAIL: double booking possible");
  } finally {
    await admin.from("businesses").delete().eq("id", biz!.id);
    await admin.auth.admin.deleteUser(user.user!.id);
  }
}

/** 20 customers race for a pickup slot with room for 3: exactly 3 win. */
async function slotRace() {
  const slug = `slots-${Date.now().toString(36)}`;
  const { data: biz } = await admin
    .from("businesses")
    .insert({ name: "Slot Race", slug, category: "food", whatsapp_number: "+6737000002", order_prefix: "SR" })
    .select("id")
    .single();
  try {
    await admin.from("slot_rules").insert(
      [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
        business_id: biz!.id,
        weekday,
        start_time: "11:00",
        end_time: "12:00",
        slot_minutes: 30,
        max_orders_per_slot: 3,
        lead_minutes: 0,
      })),
    );
    const { data: product } = await admin
      .from("products")
      .insert({ business_id: biz!.id, name: "Item", price_cents: 100 })
      .select("id")
      .single();
    const day = new Date(Date.now() + 2 * 86_400_000);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Brunei" }).format(day);
    const slot = new Date(`${date}T11:00:00+08:00`).toISOString();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        anon().rpc("place_order", {
          p_slug: slug,
          p_payload: {
            customer_name: `Slot ${i}`,
            customer_phone: `+67387${String(10000 + i).padStart(5, "0")}`,
            fulfilment: "pickup",
            scheduled_for: slot,
            items: [{ product_id: product!.id, quantity: 1, options: [] }],
          },
        }),
      ),
    );
    const won = results.filter((r) => !r.error).length;
    const full = results.filter((r) => r.error?.message === "slot_full").length;
    console.log(`slot race: attempts=20 won=${won} slot_full=${full}`);
    if (won !== 3 || full !== 17) throw new Error("FAIL: slot capacity exceeded");
  } finally {
    await admin.from("businesses").delete().eq("id", biz!.id);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
