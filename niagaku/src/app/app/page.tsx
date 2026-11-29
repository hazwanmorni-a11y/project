import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { BrandName } from "@/components/brand/logo";
import { BusinessAvatar } from "@/components/shell/business-avatar";
import { buttonVariants } from "@/components/ui/button";
import { getMemberships, requireUser } from "@/lib/auth";

/** Entry point after sign-in: onboarding, the only business, or a chooser. */
export default async function AppIndex() {
  await requireUser("/app");
  const memberships = await getMemberships();
  if (memberships.length === 0) redirect("/onboarding");
  if (memberships.length === 1) redirect(`/app/${memberships[0].business.id}`);
  const t = await getTranslations("chooser");

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8">
      <BrandName />
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <ul className="grid gap-3">
        {memberships.map((m) => (
          <li key={m.business.id}>
            <Link
              href={`/app/${m.business.id}`}
              className="flex items-center gap-3 rounded-xl border p-4 hover:bg-accent"
            >
              <BusinessAvatar name={m.business.name} logoUrl={m.business.logo_url} />
              <span className="flex-1">
                <span className="block font-medium">{m.business.name}</span>
                <span className="text-sm text-muted-foreground">{t(`role.${m.role}`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/onboarding" className={buttonVariants({ variant: "outline" })}>
        <Plus /> {t("create")}
      </Link>
    </main>
  );
}
