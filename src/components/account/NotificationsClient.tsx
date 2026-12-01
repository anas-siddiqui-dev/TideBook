"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { formatTimestamp } from "@/lib/utils";
import type { NotificationItem } from "@/types/database";

export function NotificationsClient({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const { notify } = useToast();

  const markRead = async (payload: { id?: string; markAll?: boolean }) => {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      notify("Notifications updated", "success");
      router.refresh();
    }
  };

  return (
    <div className="space-y-4">
      {items.some((n) => !n.is_read) && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => markRead({ markAll: true })}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <CheckCheck className="h-4 w-4 text-teal-600" />
            Mark all as read
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <Bell className="mx-auto h-9 w-9 text-slate-400" />
          <p className="font-semibold text-slate-900">All caught up</p>
          <p className="text-xs text-slate-500">
            Booking updates, operator approvals, and sea-gate alerts appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.is_read ? "border-slate-200 bg-white" : "border-teal-200 bg-teal-50/40"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.is_read && <span className="h-2 w-2 rounded-full bg-teal-600" />}
                  <p className="text-sm font-bold text-slate-950">{n.title}</p>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{n.body}</p>
                <p className="text-[11px] text-slate-400">{formatTimestamp(n.created_at)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.action_url && (
                  <Link
                    href={n.action_url}
                    className="inline-flex h-9 items-center rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white"
                  >
                    View
                  </Link>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead({ id: n.id })}
                    className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
