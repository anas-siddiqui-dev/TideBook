import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarCheck, Heart, Bell, Anchor, Shield } from "lucide-react";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { ProfileForm } from "@/components/account/ProfileForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Account",
};

export default async function AccountPage() {
  const status = getIntegrationStatus();
  if (!status.supabaseConfigured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 pb-24 space-y-6">
        <h1 className="font-display text-2xl font-bold">Customer Account</h1>
        <SetupBanner status={status} />
      </div>
    );
  }

  const auth = await getCurrentAuthContext();
  if (!auth) {
    redirect("/login?next=/account");
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Welcome, {auth.profile.full_name || auth.email}
        </h1>
        <p className="text-sm text-slate-600">
          Manage your coastal profile, emergency contact, and trip activity.
        </p>
      </div>

      {/* Quick Portal & Activity Links */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          href="/bookings"
          className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-teal-300 transition-colors space-y-1"
        >
          <CalendarCheck className="h-5 w-5 text-teal-700" />
          <p className="text-sm font-bold text-slate-950">Bookings</p>
          <p className="text-xs text-slate-500">Requests & history</p>
        </Link>
        <Link
          href="/saved"
          className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-teal-300 transition-colors space-y-1"
        >
          <Heart className="h-5 w-5 text-rose-600" />
          <p className="text-sm font-bold text-slate-950">Saved Trips</p>
          <p className="text-xs text-slate-500">Shortlisted rentals</p>
        </Link>
        <Link
          href="/notifications"
          className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-teal-300 transition-colors space-y-1"
        >
          <Bell className="h-5 w-5 text-amber-600" />
          <p className="text-sm font-bold text-slate-950">Notifications</p>
          <p className="text-xs text-slate-500">Alerts & approvals</p>
        </Link>
        {auth.profile.role === "admin" ? (
          <Link
            href="/admin"
            className="rounded-2xl border border-teal-200 bg-teal-50 p-4 hover:bg-teal-100 transition-colors space-y-1"
          >
            <Shield className="h-5 w-5 text-teal-800" />
            <p className="text-sm font-bold text-teal-950">Admin Console</p>
            <p className="text-xs text-teal-700">Platform controls</p>
          </Link>
        ) : (
          <Link
            href={auth.vendor ? "/provider" : "/vendor/register"}
            className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-teal-300 transition-colors space-y-1"
          >
            <Anchor className="h-5 w-5 text-[#0A2540]" />
            <p className="text-sm font-bold text-slate-950">
              {auth.vendor ? "Provider Panel" : "Become Operator"}
            </p>
            <p className="text-xs text-slate-500">
              {auth.vendor ? "Manage listings & requests" : "List huts or boats"}
            </p>
          </Link>
        )}
      </div>

      <ProfileForm profile={auth.profile} />
    </div>
  );
}
