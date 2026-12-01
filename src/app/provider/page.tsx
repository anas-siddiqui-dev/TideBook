import { redirect } from "next/navigation";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { ProviderPanel } from "@/components/provider/ProviderPanel";
import { getIntegrationStatus } from "@/lib/env";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { getVendorDashboardData } from "@/lib/services/vendor.service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Provider Workspace",
};

export default async function ProviderPage() {
  const integrationStatus = getIntegrationStatus();
  if (!integrationStatus.supabaseConfigured) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 pb-24">
        <h1 className="font-display text-2xl font-bold">Provider Workspace</h1>
        <SetupBanner status={integrationStatus} />
      </div>
    );
  }

  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login?next=/provider");
  if (auth.profile.role !== "vendor" && auth.profile.role !== "admin") {
    redirect("/vendor/register");
  }

  const data = await getVendorDashboardData(auth.userId);
  if (!data?.vendor) {
    redirect(auth.profile.role === "admin" ? "/admin" : "/vendor/register");
  }

  return (
    <ProviderPanel
      vendor={data.vendor}
      listings={data.listings}
      bookings={data.bookings}
      stats={data.stats}
    />
  );
}
