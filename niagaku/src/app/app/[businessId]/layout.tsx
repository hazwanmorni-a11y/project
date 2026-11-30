import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BrandName } from "@/components/brand/logo";
import { BusinessAvatar } from "@/components/shell/business-avatar";
import { BottomNav, SidebarNav } from "@/components/shell/nav";
import { Badge } from "@/components/ui/badge";
import { getBusinessContext, getMemberships } from "@/lib/auth";

export default async function BusinessLayout({ children, params }: LayoutProps<"/app/[businessId]">) {
  const { businessId } = await params;
  const { business, role } = await getBusinessContext(businessId);
  const memberships = await getMemberships();
  const t = await getTranslations("shell");

  return (
    <div className="flex min-h-dvh flex-1">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r p-4 lg:flex print:hidden">
        <BrandName />
        <SidebarNav businessId={business.id} mode={business.mode} />
        <form action="/auth/signout" method="post" className="mt-auto">
          <button type="submit" className="text-sm text-muted-foreground hover:text-foreground">
            {t("signOut")}
          </button>
        </form>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur print:hidden">
          <BusinessAvatar name={business.name} logoUrl={business.logo_url} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{business.name}</p>
          </div>
          <Badge variant={role === "owner" ? "secondary" : "muted"}>{t(`role.${role}`)}</Badge>
          {memberships.length > 1 ? (
            <Link href="/app" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              {t("switch")}
            </Link>
          ) : null}
        </header>
        <main className="mx-auto w-full max-w-4xl min-w-0 flex-1 px-4 pt-6 pb-24 lg:pb-10">{children}</main>
      </div>
      <BottomNav businessId={business.id} mode={business.mode} />
    </div>
  );
}
