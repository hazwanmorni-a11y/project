import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  BellRing,
  CalendarClock,
  ChevronRight,
  MessageCircle,
  QrCode,
  Scissors,
  Store,
  User,
  UserRound,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { getBusinessContext } from "@/lib/auth";

export default async function SettingsIndex({ params }: PageProps<"/app/[businessId]/settings">) {
  const { businessId } = await params;
  const { business } = await getBusinessContext(businessId);
  const t = await getTranslations("settings");
  const base = `/app/${businessId}`;
  const links = [
    { href: `${base}/share`, key: "share", icon: QrCode },
    { href: `${base}/settings/schedule`, key: "schedule", icon: CalendarClock },
    ...(business.mode === "both"
      ? [
          { href: `${base}/services`, key: "services", icon: Scissors },
          { href: `${base}/today`, key: "today", icon: BellRing },
        ]
      : []),
    { href: `${base}/settings/business`, key: "business", icon: Store },
    { href: `${base}/settings/team`, key: "team", icon: Users },
    { href: `${base}/settings/profile`, key: "profile", icon: User },
    { href: `${base}/customers`, key: "customers", icon: UserRound },
    { href: `${base}/inbox`, key: "inbox", icon: MessageCircle },
  ];
  return (
    <div className="grid grid-cols-1 gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <Card className="divide-y">
        {links.map((l) => (
          <Link key={l.key} href={l.href} className="flex items-center gap-3 p-4 hover:bg-accent">
            <l.icon aria-hidden className="size-5 text-muted-foreground" />
            <span className="flex-1">
              <span className="block font-medium">{t(`links.${l.key}.title`)}</span>
              <span className="text-sm text-muted-foreground">{t(`links.${l.key}.description`)}</span>
            </span>
            <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
          </Link>
        ))}
      </Card>
      <form action="/auth/signout" method="post">
        <button type="submit" className="text-sm font-medium text-destructive">
          {t("signOut")}
        </button>
      </form>
    </div>
  );
}
