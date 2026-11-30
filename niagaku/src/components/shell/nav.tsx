"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BellRing,
  CalendarDays,
  Home,
  MessageCircle,
  Package,
  Scissors,
  Settings,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";

export type BusinessMode = "orders" | "appointments" | "both";
import { cn } from "@/lib/utils";

type NavItem = { href: string; key: string; icon: LucideIcon; exact?: boolean };

const MOBILE: Record<BusinessMode, string[]> = {
  orders: ["dashboard", "orders", "products", "today", "settings"],
  appointments: ["dashboard", "bookings", "services", "today", "settings"],
  both: ["dashboard", "orders", "bookings", "products", "settings"],
};

function items(base: string, mode: BusinessMode): NavItem[] {
  const all: (NavItem & { modes: BusinessMode[] })[] = [
    { href: base, key: "dashboard", icon: Home, exact: true, modes: ["orders", "appointments", "both"] },
    { href: `${base}/today`, key: "today", icon: BellRing, modes: ["orders", "appointments", "both"] },
    { href: `${base}/orders`, key: "orders", icon: ShoppingBag, modes: ["orders", "both"] },
    { href: `${base}/products`, key: "products", icon: Package, modes: ["orders", "both"] },
    { href: `${base}/bookings`, key: "bookings", icon: CalendarDays, modes: ["appointments", "both"] },
    { href: `${base}/services`, key: "services", icon: Scissors, modes: ["appointments", "both"] },
    { href: `${base}/customers`, key: "customers", icon: Users, modes: ["orders", "appointments", "both"] },
    { href: `${base}/inbox`, key: "inbox", icon: MessageCircle, modes: ["orders", "appointments", "both"] },
    { href: `${base}/settings`, key: "settings", icon: Settings, modes: ["orders", "appointments", "both"] },
  ];
  return all.filter((i) => i.modes.includes(mode));
}

function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function SidebarNav({ businessId, mode }: { businessId: string; mode: BusinessMode }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="grid gap-1">
      {items(`/app/${businessId}`, mode).map((item) => {
        const active = isActive(pathname, item);
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium",
              active
                ? "bg-secondary text-secondary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <item.icon aria-hidden className="size-4" />
            {t(item.key)}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ businessId, mode }: { businessId: string; mode: BusinessMode }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <ul className="grid grid-cols-5">
        {MOBILE[mode]
          .map((key) => items(`/app/${businessId}`, mode).find((i) => i.key === key)!)
          .map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <item.icon aria-hidden className="size-5" />
                  {t(item.key === "settings" ? "more" : item.key)}
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
