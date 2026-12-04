import { notFound, redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { VendorNav } from "@/components/vendor/VendorNav";
import { ListingForm } from "@/components/vendor/ListingForm";
import type { Destination, Listing } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const auth = await getCurrentAuthContext();
  if (!auth) redirect(`/login?next=/vendor/listings/${id}/edit`);
  if (!auth.vendor) redirect("/vendor/register");

  const supabase = await createSupabaseServerClient();
  if (!supabase) notFound();

  const [{ data: listing }, { data: destinations }, { data: blockedDates }] =
    await Promise.all([
      supabase
        .from("listings")
        .select("*, images:listing_images(*)")
        .eq("id", id)
        .eq("vendor_id", auth.vendor.id)
        .maybeSingle<Listing>(),
      supabase.from("destinations").select("*").eq("is_active", true).order("name"),
      supabase
        .from("listing_availability")
        .select("id, blocked_date, reason, availability_status")
        .eq("listing_id", id)
        .order("blocked_date"),
    ]);

  if (!listing) notFound();

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Edit: {listing.title}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Approval status: <strong className="uppercase">{listing.approval_status}</strong>
        </p>
      </div>

      <VendorNav />
      <ListingForm
        destinations={(destinations ?? []) as Destination[]}
        initialListing={listing}
        initialBlockedDates={blockedDates ?? []}
      />
    </div>
  );
}
