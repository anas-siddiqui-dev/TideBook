import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { VendorNav } from "@/components/vendor/VendorNav";
import { ListingForm } from "@/components/vendor/ListingForm";
import type { Destination } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Create Listing | Operator",
};

export default async function NewListingPage() {
  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login?next=/vendor/listings/new");
  if (!auth.vendor) redirect("/vendor/register");

  const supabase = await createSupabaseServerClient();
  const { data: destinations } = supabase
    ? await supabase.from("destinations").select("*").eq("is_active", true).order("name")
    : { data: [] };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Create New Coastal Listing
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Save your listing details first, then upload photos and manage blocked calendar dates.
        </p>
      </div>

      <VendorNav />
      <ListingForm destinations={(destinations ?? []) as Destination[]} />
    </div>
  );
}
