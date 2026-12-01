"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LogOut, Save } from "lucide-react";
import { updateProfileSchema, type UpdateProfileInput } from "@/lib/validators/auth";
import { useToast } from "@/components/ui/ToastProvider";
import type { Profile } from "@/types/database";

export function ProfileForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { notify } = useToast();
  const [loggingOut, setLoggingOut] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      full_name: profile.full_name,
      phone: profile.phone ?? "",
      experience_level: profile.experience_level,
      emergency_contact: profile.emergency_contact ?? "",
      preferred_units: profile.preferred_units,
      email_notifications: profile.email_notifications,
    },
  });

  const onSubmit = async (values: UpdateProfileInput) => {
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Could not update profile", "error");
      return;
    }
    notify("Profile and coastal safety settings saved.", "success");
    router.refresh();
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    notify("Signed out", "info");
    router.push("/");
    router.refresh();
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-950">
            Profile & Safety Preferences
          </h2>
          <p className="text-xs text-slate-500">
            Role: <span className="font-semibold uppercase">{profile.role}</span> · {profile.email}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          {loggingOut ? "Signing out..." : "Sign out"}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Full name</label>
          <input
            type="text"
            {...register("full_name")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
          {errors.full_name && (
            <p className="mt-1 text-xs text-rose-600">{errors.full_name.message}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Phone number</label>
          <input
            type="tel"
            {...register("phone")}
            placeholder="+1 555-0100"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Watercraft Experience Level
          </label>
          <select
            {...register("experience_level")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Emergency Contact
          </label>
          <input
            type="text"
            {...register("emergency_contact")}
            placeholder="Name & phone"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Preferred Units
          </label>
          <select
            {...register("preferred_units")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          >
            <option value="metric">Metric (m, °C, knots)</option>
            <option value="imperial">Imperial (ft, °F, knots)</option>
          </select>
        </div>

        <div className="flex items-center pt-5">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              {...register("email_notifications")}
              className="h-4 w-4 rounded border-slate-300 text-teal-600"
            />
            Receive email updates when provider is enabled
          </label>
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0A2540] px-5 text-sm font-semibold text-white hover:bg-[#113a63] cursor-pointer"
      >
        <Save className="h-4 w-4" />
        {isSubmitting ? "Saving..." : "Save Profile"}
      </button>
    </form>
  );
}
