import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ProductForm } from "@/components/products/product-form";
import { getBusinessContext } from "@/lib/auth";
import type { OptionChoice } from "@/lib/catalog/types";
import { createClient } from "@/lib/supabase/server";

function centsToInput(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export default async function EditProductPage({
  params,
}: PageProps<"/app/[businessId]/products/[productId]">) {
  const { businessId, productId } = await params;
  const { business, role } = await getBusinessContext(businessId);
  if (role !== "owner") redirect(`/app/${businessId}/products`);
  if (!/^[0-9a-f-]{36}$/i.test(productId)) notFound();
  const t = await getTranslations("products");
  const supabase = await createClient();
  const [{ data: product }, { data: categories }] = await Promise.all([
    supabase
      .from("products")
      .select("*, product_options(*)")
      .eq("id", productId)
      .eq("business_id", businessId)
      .is("archived_at", null)
      .maybeSingle(),
    supabase.from("categories").select("id, name").eq("business_id", businessId).order("sort_order"),
  ]);
  if (!product) notFound();

  return (
    <div className="grid grid-cols-1 gap-6">
      <h1 className="text-2xl font-bold">{t("editTitle", { name: product.name })}</h1>
      <ProductForm
        businessId={businessId}
        currency={business.currency}
        categories={categories ?? []}
        initial={{
          id: product.id,
          name: product.name,
          description: product.description ?? "",
          price: centsToInput(product.price_cents),
          category_id: product.category_id ?? "",
          image_url: product.image_url,
          daily_limit: product.daily_limit ?? "",
          is_available: product.is_available,
          options: [...product.product_options]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((o) => ({
              group_name: o.group_name,
              required: o.required,
              max_choices: o.max_choices,
              choices: (o.choices as unknown as OptionChoice[]).map((c) => ({
                id: c.id,
                label: c.label,
                price_delta: centsToInput(c.price_delta_cents),
              })),
            })),
        }}
      />
    </div>
  );
}
