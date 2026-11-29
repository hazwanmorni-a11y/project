import { getTranslations } from "next-intl/server";
import { ProductsManager } from "@/components/products/products-manager";
import { getBusinessContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function ProductsPage({ params }: PageProps<"/app/[businessId]/products">) {
  const { businessId } = await params;
  const { business, role } = await getBusinessContext(businessId);
  const t = await getTranslations("products");
  const supabase = await createClient();
  const [{ data: products }, { data: categories }] = await Promise.all([
    supabase
      .from("products")
      .select(
        "id, name, price_cents, image_url, is_available, daily_limit, category_id, product_options(count)",
      )
      .eq("business_id", businessId)
      .is("archived_at", null)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("categories")
      .select("id, name")
      .eq("business_id", businessId)
      .order("sort_order")
      .order("created_at"),
  ]);

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{role === "owner" ? t("subtitle") : t("staffSubtitle")}</p>
      </div>
      <ProductsManager
        businessId={businessId}
        isOwner={role === "owner"}
        currency={business.currency}
        initialCategories={categories ?? []}
        initialProducts={(products ?? []).map(({ product_options, ...p }) => ({
          ...p,
          option_count: (product_options as unknown as { count: number }[])?.[0]?.count ?? 0,
        }))}
      />
    </div>
  );
}
