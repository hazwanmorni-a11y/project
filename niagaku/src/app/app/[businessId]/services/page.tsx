import { getTranslations } from "next-intl/server";
import { ServicesManager } from "@/components/schedule/services-manager";
import { getBusinessContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function ServicesPage({ params }: PageProps<"/app/[businessId]/services">) {
  const { businessId } = await params;
  const { business, role } = await getBusinessContext(businessId);
  const t = await getTranslations("services");
  const supabase = await createClient();
  const { data: services } = await supabase
    .from("services")
    .select("id, name, description, duration_minutes, buffer_minutes, price_cents, is_active")
    .eq("business_id", businessId)
    .is("archived_at", null)
    .order("sort_order")
    .order("created_at");
  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      <ServicesManager
        businessId={businessId}
        isOwner={role === "owner"}
        currency={business.currency}
        services={services ?? []}
      />
    </div>
  );
}
