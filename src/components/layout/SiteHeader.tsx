
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Waves, Bell, UserCircle2, Shield } from "lucide-react";
import type { AuthContext } from "@/lib/services/auth.service";
import { LanguageSelector } from "@/components/layout/LanguageSelector";
import { useI18n } from "@/lib/i18n";

interface SiteHeaderProps {
  auth: AuthContext | null;
  unreadNotifications?: number;
}

const pillClass =
  "group relative isolate inline-flex h-10 items-center justify-center overflow-hidden rounded-full px-3 lg:px-4 text-[10px] lg:text-[11px] font-semibold uppercase tracking-wider transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300";

export function SiteHeader({ auth, unreadNotifications = 0 }: SiteHeaderProps) {
  const { t } = useI18n();
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "Home" },
    { href: "/explore", label: "Destinations" },
    { href: "/karachi-beach-huts", label: "Beach Huts" },
    { href: "/safety", label: "Sea Gate" },
    { href: "/agents", label: "AI Planner" },
    { href: "/provider", label: "Partner Portal", prefetch: false },
  ];

  const active = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 shadow-[0_8px_28px_rgba(6,24,44,0.05)] backdrop-blur-xl">
      <div className="mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-3 px-3 sm:px-6 lg:px-8">

        <Link href="/" aria-label="TideBook home" className="flex shrink-0 items-center gap-2.5 rounded-full">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#3B66F5] text-white shadow-lg transition-transform duration-500 hover:rotate-180">
            <Waves className="h-5 w-5" />
          </span>
          <span className="hidden flex-col font-display text-lg font-bold leading-none tracking-tight sm:flex">
            TideBook
            <span className="mt-1 text-[8px] font-semibold uppercase tracking-[0.24em] text-slate-400">
              Explore the coast
            </span>
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center justify-center rounded-full bg-[#06182c] p-1.5 shadow-[0_8px_24px_rgba(6,24,44,0.18)] md:flex"
        >
          {navItems.map((item) => {
            const selected = active(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={item.prefetch}
                aria-current={selected ? "page" : undefined}
                className={`${pillClass} ${
                  selected
                    ? "bg-[#3B66F5] text-white shadow-md"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                {!selected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 translate-y-full rounded-full bg-[#3B66F5] transition-transform duration-500 ease-out group-hover:translate-y-0"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}

          {auth?.profile.role === "admin" && (
            <Link
              href="/admin"
              aria-current={active("/admin") ? "page" : undefined}
              className={`${pillClass} ${
                active("/admin") ? "bg-[#3B66F5] text-white" : "text-teal-200 hover:text-white"
              }`}
            >
              <span className="absolute inset-0 -z-10 translate-y-full rounded-full bg-[#3B66F5] transition-transform duration-500 group-hover:translate-y-0" />
              <Shield className="relative z-10 mr-1.5 h-3.5 w-3.5" />
              <span className="relative z-10">{t("admin")}</span>
            </Link>
          )}
        </nav>

        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
          <LanguageSelector compact />

          {auth ? (
            <>
              <Link
                href="/notifications"
                aria-label="Notifications"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100"
              >
                <Bell className="h-5 w-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadNotifications > 9 ? "9+" : unreadNotifications}
                  </span>
                )}
              </Link>

              <Link
                href="/account"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-teal-200 hover:bg-teal-50 sm:px-3"
              >
                <UserCircle2 className="h-5 w-5 text-teal-700" />
                <span className="hidden max-w-28 truncate sm:inline">
                  {auth.profile.full_name || "Account"}
                </span>
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-full border border-slate-300 px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-500 sm:px-4 sm:text-sm"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="hidden h-9 items-center rounded-full bg-[#3B66F5] px-4 text-xs font-semibold text-white shadow-md transition-colors hover:bg-[#3158d8] sm:inline-flex sm:text-sm"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
