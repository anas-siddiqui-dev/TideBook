import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { VendorRegisterForm } from "@/components/vendor/VendorRegisterForm";
import type { Destination } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Operator Onboarding",
};

export default async function VendorRegisterPage() {
  const status = getIntegrationStatus();
  if (!status.supabaseConfigured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 pb-24 space-y-6">
        <h1 className="font-display text-2xl font-bold">Become a TideBook Operator</h1>
        <SetupBanner status={status} />
      </div>
    );
  }

  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login?next=/vendor/register");
  if (auth.vendor) redirect("/vendor");

  const supabase = await createSupabaseServerClient();
  const { data: destinations } = supabase
    ? await supabase.from("destinations").select("*").eq("is_active", true).order("name")
    : { data: [] };

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Operator Onboarding
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Register your beach hut, charter boat, or jet ski business. New operators follow platform approval rules and cannot override official Sea Gate statuses.
        </p>
      </div>

      <VendorRegisterForm destinations={(destinations ?? []) as Destination[]} />
    </div>
  );
}
