import { requireAdminPage } from "@/lib/services/admin-guard";
import { getAdminOverviewData } from "@/lib/services/admin.service";
import { AdminNav } from "@/components/admin/AdminNav";
import { AdminUsersClient } from "@/components/admin/AdminUsersClient";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const guard = await requireAdminPage("/admin/users");
  if (!guard.configured || guard.forbidden) return null;
  const data = await getAdminOverviewData();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
        Users & Role Management
      </h1>
      <AdminNav />
      <AdminUsersClient
        users={data?.users ?? []}
        currentAdminId={guard.context.userId}
      />
    </div>
  );
}
