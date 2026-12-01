import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AuditLog, Booking, Listing, PlatformSetting, Profile, Vendor } from "@/types/database";

export async function getAdminOverviewData() {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return null;
  }

  const [
    profilesRes,
    vendorsRes,
    listingsRes,
    bookingsRes,
    auditRes,
    settingsRes,
  ] = await Promise.all([
    admin.from("profiles").select("*").order("created_at", { ascending: false }),
    admin
      .from("vendors")
      .select("*, destination:destinations(name)")
      .order("created_at", { ascending: false }),
    admin
      .from("listings")
      .select("*, vendor:vendors(business_name), destination:destinations(name)")
      .order("created_at", { ascending: false }),
    admin
      .from("bookings")
      .select(
        "*, listing:listings(title), vendor:vendors(business_name), customer:profiles!bookings_customer_id_fkey(full_name, email)"
      )
      .order("created_at", { ascending: false })
      .limit(100),
    admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(80),
    admin.from("platform_settings").select("*").order("key"),
  ]);

  const users = (profilesRes.data ?? []) as Profile[];
  const vendors = (vendorsRes.data ?? []) as Vendor[];
  const listings = (listingsRes.data ?? []) as Listing[];
  const bookings = (bookingsRes.data ?? []) as Booking[];
  const auditLogs = (auditRes.data ?? []) as AuditLog[];
  const settings = (settingsRes.data ?? []) as PlatformSetting[];

  return {
    users,
    vendors,
    listings,
    bookings,
    auditLogs,
    settings,
    metrics: {
      totalUsers: users.length,
      pendingVendors: vendors.filter((v) => v.status === "pending").length,
      approvedVendors: vendors.filter((v) => v.status === "approved").length,
      pendingListings: listings.filter((l) => l.approval_status === "pending").length,
      approvedListings: listings.filter((l) => l.approval_status === "approved").length,
      pendingBookings: bookings.filter((b) => b.status === "pending_approval").length,
      totalBookings: bookings.length,
    },
  };
}
