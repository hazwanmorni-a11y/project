"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  CalendarDays,
  Home,
  MessageCircle,
  Package,
  Settings,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = { href: string; key: string; icon: LucideIcon; mobile: boolean; exact?: boolean };

function items(base: string): NavItem[] {
  return [
    { href: base, key: "dashboard", icon: Home, mobile: true, exact: true },
    { href: `${base}/orders`, key: "orders", icon: ShoppingBag, mobile: true },
    { href: `${base}/products`, key: "products", icon: Package, mobile: true },
    { href: `${base}/bookings`, key: "bookings", icon: CalendarDays, mobile: true },
    { href: `${base}/customers`, key: "customers", icon: Users, mobile: false },
    { href: `${base}/inbox`, key: "inbox", icon: MessageCircle, mobile: false },
    { href: `${base}/settings`, key: "settings", icon: Settings, mobile: true },
  ];
}

function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function SidebarNav({ businessId }: { businessId: string }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="grid gap-1">
      {items(`/app/${businessId}`).map((item) => {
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

export function BottomNav({ businessId }: { businessId: string }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <ul className="grid grid-cols-5">
        {items(`/app/${businessId}`)
          .filter((i) => i.mobile)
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
