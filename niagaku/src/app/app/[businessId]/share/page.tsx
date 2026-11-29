import { getTranslations } from "next-intl/server";
import { ShareLinkCard } from "@/components/business/share-link-card";
import { QrShare } from "@/components/business/qr-share";
import { getBusinessContext } from "@/lib/auth";
import { siteUrl } from "@/lib/site";

export default async function SharePage({ params }: PageProps<"/app/[businessId]/share">) {
  const { businessId } = await params;
  const { business } = await getBusinessContext(businessId);
  const t = await getTranslations("share");
  const url = `${siteUrl()}/b/${business.slug}`;
  return (
    <div className="grid grid-cols-1 gap-6">
      <h1 className="text-2xl font-bold print:hidden">{t("title")}</h1>
      <div className="print:hidden">
        <ShareLinkCard url={url} businessName={business.name} />
      </div>
      <QrShare url={url} slug={business.slug} businessName={business.name} logoUrl={business.logo_url} />
    </div>
  );
}
