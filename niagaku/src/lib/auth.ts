import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Business, MemberRole } from "@/lib/supabase/types";

export type SessionUser = { id: string; email: string | null; phone: string | null };

/** The signed-in user, verified with Supabase Auth (not just the cookie). */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null, phone: data.user.phone ?? null };
});

export async function requireUser(next = "/app"): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export type Membership = {
  role: MemberRole;
  business: Pick<Business, "id" | "name" | "slug" | "logo_url">;
};

export const getMemberships = cache(async (): Promise<Membership[]> => {
  const user = await getUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("business_members")
    .select("role, business:businesses!inner(id, name, slug, logo_url)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Membership[];
});

export type BusinessContext = { user: SessionUser; role: MemberRole; business: Business };

/** Load a business the current user belongs to, or 404. RLS enforces membership too. */
export const getBusinessContext = cache(async (businessId: string): Promise<BusinessContext> => {
  const user = await requireUser(`/app/${businessId}`);
  if (!/^[0-9a-f-]{36}$/i.test(businessId)) notFound();
  const supabase = await createClient();
  const [{ data: business }, { data: member }] = await Promise.all([
    supabase.from("businesses").select("*").eq("id", businessId).maybeSingle(),
    supabase
      .from("business_members")
      .select("role")
      .eq("business_id", businessId)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  if (!business || !member) notFound();
  return { user, role: member.role, business };
});

export async function requireOwner(businessId: string): Promise<BusinessContext> {
  const ctx = await getBusinessContext(businessId);
  if (ctx.role !== "owner") throw new Error("Only the owner can do this");
  return ctx;
}
