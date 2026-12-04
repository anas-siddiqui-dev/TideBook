"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, ShieldCheck, CalendarCheck, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/safety", label: "Sea Gate", icon: ShieldCheck },
  { href: "/bookings", label: "Trips", icon: CalendarCheck },
  { href: "/account", label: "Account", icon: User },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();

  if (pathname.startsWith("/listings/")) return null;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const label =
            item.href === "/explore"
              ? t("explore")
              : item.href === "/safety"
                ? t("seaGate")
                : item.href === "/bookings"
                  ? t("trips")
                  : item.label;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={item.href === "/bookings" || item.href === "/account" ? false : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-1 min-h-11 text-[11px] font-medium transition-colors",
                active ? "text-teal-700 font-semibold" : "text-slate-500 hover:text-slate-900"
              )}
            >
              <Icon
                className={cn("h-5 w-5", active ? "text-teal-700" : "text-slate-500")}
                aria-hidden="true"
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
