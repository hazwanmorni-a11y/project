import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { getBusinessContext } from "@/lib/auth";
import { parseOpeningHours } from "@/lib/hours";
import { BusinessForm } from "./business-form";

export default async function BusinessSettingsPage({
  params,
}: PageProps<"/app/[businessId]/settings/business">) {
  const { businessId } = await params;
  const { business, role } = await getBusinessContext(businessId);
  const t = await getTranslations("settings.business");
  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      {role !== "owner" ? <Alert>{t("staffReadOnly")}</Alert> : null}
      <BusinessForm
        businessId={business.id}
        readOnly={role !== "owner"}
        logoUrl={business.logo_url}
        initial={{
          name: business.name,
          slug: business.slug,
          category: business.category,
          whatsapp_number: business.whatsapp_number,
          address: business.address ?? "",
          currency: business.currency,
          timezone: business.timezone,
          opening_hours: parseOpeningHours(business.opening_hours),
          is_public: business.is_public,
          order_prefix: business.order_prefix,
        }}
      />
    </div>
  );
}
