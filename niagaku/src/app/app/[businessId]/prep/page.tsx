import { getTranslations } from "next-intl/server";
import { PrintButton } from "@/components/today/print-button";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getBusinessContext } from "@/lib/auth";
import { dayLabel, formatTimeOfDay, localDateString } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";
import { orderDateSchema } from "@/lib/validation/order";

type Prep = {
  order_count: number;
  products: { name: string; quantity: number; options: { label: string; quantity: number }[] }[];
  slots: { slot: string | null; orders: number; items: { name: string; quantity: number }[] }[];
};

export default async function PrepPage({ params, searchParams }: PageProps<"/app/[businessId]/prep">) {
  const { businessId } = await params;
  const query = await searchParams;
  const { business } = await getBusinessContext(businessId);
  const t = await getTranslations("prep");
  const today = localDateString(new Date(), business.timezone);
  const parsed = orderDateSchema.safeParse(query.date);
  const date = parsed.success ? parsed.data : today;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_prep_summary", { p_business_id: businessId, p_date: date });
  const prep = (data as unknown as Prep) ?? { order_count: 0, products: [], slots: [] };

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <h1 className="mr-auto text-2xl font-bold">{t("title")}</h1>
        <form className="flex items-end gap-2">
          <div className="grid gap-1">
            <label htmlFor="prep-date" className="text-sm font-medium">
              {t("date")}
            </label>
            <Input id="prep-date" type="date" name="date" defaultValue={date} className="w-auto" />
          </div>
          <Button type="submit" variant="outline">
            {t("show")}
          </Button>
        </form>
        <PrintButton label={t("print")} />
      </div>

      <section className="print-area grid gap-6 rounded-xl border bg-white p-5 text-gray-900 print:border-0 print:p-0">
        <header>
          <p className="text-sm text-gray-600">{business.name}</p>
          <h2 className="text-2xl font-bold">
            {t("heading", { date: dayLabel(date, today, { today: t("today"), tomorrow: t("tomorrow") }) })}
          </h2>
          <p className="text-sm text-gray-600" data-testid="prep-orders">
            {t("orders", { count: prep.order_count })}
          </p>
        </header>
        {prep.products.length === 0 ? (
          <p className="text-gray-600">{t("empty")}</p>
        ) : (
          <table className="w-full text-left" data-testid="prep-table">
            <thead>
              <tr className="border-b text-sm text-gray-600">
                <th className="py-2">{t("product")}</th>
                <th className="py-2 text-right">{t("qty")}</th>
              </tr>
            </thead>
            <tbody>
              {prep.products.map((p) => (
                <tr key={p.name} className="border-b align-top">
                  <td className="py-2">
                    <p className="font-semibold">{p.name}</p>
                    {p.options.map((o) => (
                      <p key={o.label} className="text-sm text-gray-600">
                        {o.label} × {o.quantity}
                      </p>
                    ))}
                  </td>
                  <td className="py-2 text-right text-xl font-bold tabular-nums" data-testid="prep-qty">
                    {p.quantity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {prep.slots.length > 1 || prep.slots.some((s) => s.slot) ? (
          <div className="grid gap-3">
            <h3 className="font-semibold">{t("bySlot")}</h3>
            <ul className="grid gap-2 sm:grid-cols-2 print:grid-cols-2">
              {prep.slots.map((s) => (
                <li key={s.slot ?? "asap"} className="break-inside-avoid rounded-lg border p-3">
                  <p className="font-semibold">
                    {s.slot ? formatTimeOfDay(s.slot, business.timezone) : t("asap")} ·{" "}
                    {t("orders", { count: s.orders })}
                  </p>
                  <p className="text-sm text-gray-700">
                    {s.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
