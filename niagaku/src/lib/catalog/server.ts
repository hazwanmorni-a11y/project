import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { parseOpeningHours } from "@/lib/hours";
import type { Catalog } from "./types";

export const getPublicCatalog = cache(async (slug: string): Promise<Catalog | null> => {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_catalog", { p_slug: slug });
  if (error || !data) return null;
  const catalog = data as unknown as Catalog;
  catalog.business.opening_hours = parseOpeningHours(catalog.business.opening_hours);
  return catalog;
});
