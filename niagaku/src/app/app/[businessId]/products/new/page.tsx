import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ProductForm } from "@/components/products/product-form";
import { getBusinessContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function NewProductPage({ params }: PageProps<"/app/[businessId]/products/new">) {
  const { businessId } = await params;
  const { business, role } = await getBusinessContext(businessId);
  if (role !== "owner") redirect(`/app/${businessId}/products`);
  const t = await getTranslations("products");
  const supabase = await createClient();
  const { data: categories } = await supabase
    .from("categories")
    .select("id, name")
    .eq("business_id", businessId)
    .order("sort_order");
  return (
    <div className="grid grid-cols-1 gap-6">
      <h1 className="text-2xl font-bold">{t("newTitle")}</h1>
      <ProductForm
        businessId={businessId}
        currency={business.currency}
        categories={categories ?? []}
        initial={{
          id: null,
          name: "",
          description: "",
          price: "",
          category_id: categories?.[0]?.id ?? "",
          image_url: null,
          daily_limit: "",
          is_available: true,
          options: [],
        }}
      />
    </div>
  );
}
