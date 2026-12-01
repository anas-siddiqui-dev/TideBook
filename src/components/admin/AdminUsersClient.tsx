"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/ToastProvider";
import type { Profile, UserRole } from "@/types/database";

export function AdminUsersClient({
  users,
  currentAdminId,
}: {
  users: Profile[];
  currentAdminId: string;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const updateUser = async (
    id: string,
    payload: { role?: UserRole; is_suspended?: boolean }
  ) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not update user", "error");
        return;
      }
      notify("User permissions updated and audited.", "success");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">
          <tr>
            <th className="px-4 py-3">User</th>
            <th className="px-4 py-3">Role</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {users.map((u) => (
            <tr key={u.id}>
              <td className="px-4 py-3">
                <p className="font-semibold text-slate-900">{u.full_name || "Unnamed"}</p>
                <p className="text-xs text-slate-500">{u.email}</p>
              </td>
              <td className="px-4 py-3">
                <select
                  value={u.role}
                  disabled={busyId === u.id || u.id === currentAdminId}
                  onChange={(e) => updateUser(u.id, { role: e.target.value as UserRole })}
                  className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold"
                >
                  <option value="customer">customer</option>
                  <option value="vendor">vendor</option>
                  <option value="admin">admin</option>
                </select>
              </td>
              <td className="px-4 py-3 text-xs">
                {u.is_suspended ? (
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700">
                    Suspended
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                    Active
                  </span>
                )}
              </td>
              <td className="px-4 py-3">
                {u.id !== currentAdminId && (
                  <button
                    type="button"
                    disabled={busyId === u.id}
                    onClick={() => updateUser(u.id, { is_suspended: !u.is_suspended })}
                    className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {u.is_suspended ? "Restore" : "Suspend"}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
