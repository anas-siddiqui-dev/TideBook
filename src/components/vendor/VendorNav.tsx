"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, List, CalendarCheck, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/vendor", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/vendor/listings", label: "Listings", icon: List },
  { href: "/vendor/bookings", label: "Requests", icon: CalendarCheck },
  { href: "/vendor/settings", label: "Business", icon: Settings },
];

export function VendorNav() {
  const pathname = usePathname();
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {LINKS.map((item) => {
        const Icon = item.icon;
        const active = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors",
              active
                ? "bg-[#0A2540] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
