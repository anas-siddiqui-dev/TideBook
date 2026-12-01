import { requireAdminPage } from "@/lib/services/admin-guard";
import { getAdminOverviewData } from "@/lib/services/admin.service";
import { AdminNav } from "@/components/admin/AdminNav";
import { AdminListingsClient } from "@/components/admin/AdminListingsClient";

export const dynamic = "force-dynamic";

export default async function AdminListingsPage() {
  const guard = await requireAdminPage("/admin/listings");
  if (!guard.configured || guard.forbidden) return null;
  const data = await getAdminOverviewData();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
        Listing Moderation
      </h1>
      <AdminNav />
      <AdminListingsClient listings={data?.listings ?? []} />
    </div>
  );
}
