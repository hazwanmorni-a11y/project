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
  console.log("PASS");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
