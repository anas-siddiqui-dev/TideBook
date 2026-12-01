import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { CustomerBookingsClient } from "@/components/account/CustomerBookingsClient";
import type { Booking } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Trips & Bookings",
};

export default async function BookingsPage() {
  const status = getIntegrationStatus();
  if (!status.supabaseConfigured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 pb-24 space-y-6">
        <h1 className="font-display text-2xl font-bold">My Trips & Bookings</h1>
        <SetupBanner status={status} />
      </div>
    );
  }

  const auth = await getCurrentAuthContext();
  if (!auth) {
    redirect("/login?next=/bookings");
  }

  const supabase = await createSupabaseServerClient();
  const { data } = supabase
    ? await supabase
        .from("bookings")
        .select(
          "*, listing:listings(id, title, slug, category), vendor:vendors(id, business_name, contact_email, contact_phone, whatsapp_number, pickup_location, base_location)"
        )
        .eq("customer_id", auth.userId)
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          My Trips & Enquiries
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Track operator approvals, sea-condition statuses at booking, and manage cancellations.
        </p>
      </div>

      <CustomerBookingsClient bookings={(data ?? []) as Booking[]} />
    </div>
  );
}
