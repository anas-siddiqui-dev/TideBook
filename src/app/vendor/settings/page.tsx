import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { VendorNav } from "@/components/vendor/VendorNav";
import { VendorRegisterForm } from "@/components/vendor/VendorRegisterForm";
import type { Destination } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Business Settings | Operator",
};

export default async function VendorSettingsPage() {
  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login?next=/vendor/settings");
  if (!auth.vendor) redirect("/vendor/register");

  const supabase = await createSupabaseServerClient();
  const { data: destinations } = supabase
    ? await supabase.from("destinations").select("*").eq("is_active", true).order("name")
    : { data: [] };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Operator Business Profile
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Keep your marina base, license info, and operations contact details up to date.
        </p>
      </div>

      <VendorNav />
      <VendorRegisterForm
        destinations={(destinations ?? []) as Destination[]}
        existingVendor={auth.vendor}
      />
    </div>
  );
}
