import { redirect } from "next/navigation";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { getUserNotifications } from "@/lib/services/notification.service";
import { getIntegrationStatus } from "@/lib/env";
import { SetupBanner } from "@/components/ui/SetupBanner";
import { NotificationsClient } from "@/components/account/NotificationsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Notifications",
};

export default async function NotificationsPage() {
  const status = getIntegrationStatus();
  if (!status.supabaseConfigured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 pb-24 space-y-6">
        <h1 className="font-display text-2xl font-bold">Notifications</h1>
        <SetupBanner status={status} />
      </div>
    );
  }

  const auth = await getCurrentAuthContext();
  if (!auth) {
    redirect("/login?next=/notifications");
  }

  const items = await getUserNotifications(auth.userId);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
          Notification Center
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Persisted in-app booking updates, operator requests, and sea-gate alerts.
        </p>
      </div>

      <NotificationsClient items={items} />
    </div>
  );
}
