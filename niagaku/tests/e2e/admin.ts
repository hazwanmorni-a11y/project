import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

/** Service-role client for test setup only (reads .env.local like the seed script). */
function env(name: string): string {
  if (process.env[name]) return process.env[name]!;
  const file = readFileSync(join(process.cwd(), ".env.local"), "utf8");
  const line = file.split("\n").find((l) => l.startsWith(`${name}=`));
  if (!line) throw new Error(`${name} missing from .env.local`);
  return line.slice(name.length + 1).trim();
}

export const admin = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const ALWAYS_OPEN = Object.fromEntries(
  DAYS.map((d) => [
    d,
    [
      { open: "00:00", close: "12:00" },
      { open: "12:00", close: "00:00" },
    ],
  ]),
);
export const ALWAYS_CLOSED = Object.fromEntries(DAYS.map((d) => [d, []]));

export async function setDemoHours(hours: Record<string, unknown>) {
  const { error } = await admin.from("businesses").update({ opening_hours: hours }).eq("slug", "warung-demo");
  if (error) throw error;
}

export function randomPhone(): string {
  return `8${Math.floor(100000 + Math.random() * 899999)}`; // local Brunei format, 7 digits
}
