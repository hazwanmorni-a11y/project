/**
 * Seed demo data: "Warung Demo", a nasi katok seller in Kuala Belait.
 * Idempotent: safe to run many times. Uses the SECRET key, so run it only from
 * your machine or CI, never in the browser.
 *
 *   pnpm seed
 *
 * Phase 0 seeds the business, an owner and a staff member. Later phases add
 * products, customers and orders to this same script.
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

  console.log(`Seeded Warung Demo (${saved.id})`);
  console.log(`  Public page: /b/${DEMO.slug}`);
  console.log(`  Owner: ${DEMO.owner.email}   Staff: ${DEMO.staff.email}  (sign in with magic link)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
