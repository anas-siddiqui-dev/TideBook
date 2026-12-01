"use client";

import Link from "next/link";
import { Waves, Bell, UserCircle2, Shield } from "lucide-react";
import type { AuthContext } from "@/lib/services/auth.service";
import { LanguageSelector } from "@/components/layout/LanguageSelector";
import { useI18n } from "@/lib/i18n";

interface SiteHeaderProps {
  auth: AuthContext | null;
  unreadNotifications?: number;
}

export function SiteHeader({ auth, unreadNotifications = 0 }: SiteHeaderProps) {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white">
      <div className="mx-auto grid h-[72px] max-w-7xl grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6 lg:px-8">
        <div className="flex items-center">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-xl py-1"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B66F5] text-white">
              <Waves className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="hidden sm:flex flex-col leading-none">
              <span className="font-display text-lg font-bold tracking-tight">TideBook</span>
            </span>
          </Link>

        </div>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center justify-center gap-7">
            <Link
              href="/"
              className="text-sm font-semibold text-slate-900"
            >
              Home
            </Link>
            <Link
              href="/explore"
              className="text-sm font-medium text-slate-600 hover:text-slate-950"
            >
              Destinations
            </Link>
            <Link
              href="/safety"
              className="text-sm font-medium text-slate-600 hover:text-slate-950"
            >
              Sea Gate
            </Link>
            <Link
              href="/agents"
              className="text-sm font-medium text-slate-600 hover:text-slate-950"
            >
              AI Planner
            </Link>
            <Link
              href="/provider"
              className="text-sm font-medium text-slate-600 hover:text-slate-950"
            >
              Partner Portal
            </Link>
            {auth?.profile.role === "admin" && (
              <Link
                href="/admin"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 transition-colors"
              >
                <Shield className="h-4 w-4" />
                {t("admin")}
              </Link>
            )}
        </nav>

        <div className="flex items-center justify-end gap-2">
          <LanguageSelector compact />
          {auth ? (
            <>
              <Link
                href="/notifications"
                aria-label="Notifications"
                className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <Bell className="h-5 w-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-2 right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadNotifications > 9 ? "9+" : unreadNotifications}
                  </span>
                )}
              </Link>
              <Link
                href="/account"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <UserCircle2 className="h-5 w-5 text-teal-700" />
                <span className="hidden sm:inline max-w-28 truncate">
                  {auth.profile.full_name || "Account"}
                </span>
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-10 items-center rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:border-slate-400"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex h-10 items-center rounded-full bg-[#3B66F5] px-4 text-sm font-semibold text-white hover:bg-[#3158d8]"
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
