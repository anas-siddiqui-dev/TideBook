"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Waves } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { registerSchema, type RegisterInput } from "@/lib/validators/auth";
import { useToast } from "@/components/ui/ToastProvider";
import { useI18n } from "@/lib/i18n";
import { LanguageSelector } from "@/components/layout/LanguageSelector";

export default function RegisterPage() {
  const router = useRouter();
  const { notify } = useToast();
  const { t } = useI18n();
  const [submitting, setSubmitting] = useState(false);
  const [roleChoice, setRoleChoice] = useState<"customer" | "partner" | null>(() => {
    if (typeof window === "undefined") return null;
    const stored = window.localStorage.getItem("tidebook_role");
    return stored === "customer" || stored === "partner" ? stored : null;
  });

  const chooseRole = (role: "customer" | "partner") => {
    setRoleChoice(role);
    window.localStorage.setItem("tidebook_role", role);
    document.cookie = `tidebook_role=${role};path=/;max-age=31536000;SameSite=Lax`;
  };

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterInput) => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      notify("Supabase Auth is not configured in .env.local yet.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          data: {
            full_name: values.fullName,
            role: roleChoice === "partner" ? "vendor" : "customer",
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?role=${roleChoice === "partner" ? "partner" : "customer"}`,
        },
      });

      if (error) {
        notify(error.message, "error");
        return;
      }

      if (data.session) {
        notify("Welcome to TideBook! Account created.", "success");
        router.push(roleChoice === "partner" ? "/vendor/register" : "/account");
        router.refresh();
      } else {
        notify("Check your email to confirm your TideBook account.", "success");
        router.push("/login");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 pb-24">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5"
      >
        <div className="space-y-1 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white">
            <Waves className="h-6 w-6" />
          </span>
          <h1 className="font-display text-2xl font-bold text-slate-950 pt-2">
            Create TideBook Account
          </h1>
          <p className="text-sm text-slate-600">
            Save trips, receive live sea-gate updates, and submit guided booking requests.
          </p>
        </div>

        {!roleChoice ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-950">{t("roleTitle")}</p>
                <p className="text-xs text-slate-500">{t("roleSubtitle")}</p>
              </div>
              <LanguageSelector />
            </div>
            <button type="button" onClick={() => chooseRole("customer")} className="w-full rounded-2xl border border-slate-200 p-4 text-left hover:border-teal-600">
              <span className="block text-sm font-bold text-slate-950">{t("customer")}</span>
              <span className="mt-1 block text-xs text-slate-600">{t("customerDescription")}</span>
            </button>
            <button type="button" onClick={() => chooseRole("partner")} className="w-full rounded-2xl border border-slate-200 p-4 text-left hover:border-teal-600">
              <span className="block text-sm font-bold text-slate-950">{t("partner")}</span>
              <span className="mt-1 block text-xs text-slate-600">{t("partnerDescription")}</span>
            </button>
          </div>
        ) : (
          <>

        <div className="space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Full name
            </label>
            <input
              id="reg-name"
              type="text"
              {...register("fullName")}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            {errors.fullName && (
              <p className="mt-1 text-xs text-rose-600">{errors.fullName.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1">
              Email address
            </label>
            <input
              id="reg-email"
              type="email"
              {...register("email")}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 mb-1">
              Password (8+ characters)
            </label>
            <input
              id="reg-password"
              type="password"
              {...register("password")}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
              Confirm password
            </label>
            <input
              id="reg-confirm"
              type="password"
              {...register("confirmPassword")}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            {errors.confirmPassword && (
              <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword.message}</p>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="h-12 w-full rounded-2xl bg-[#0A2540] text-sm font-semibold text-white hover:bg-[#113a63] disabled:opacity-50 cursor-pointer"
        >
          {submitting ? "Creating account..." : "Create Account"}
        </button>

        <p className="text-center text-xs text-slate-600">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-teal-700 hover:underline">
            Sign in
          </Link>
        </p>
        </>
      )}
      </form>
    </div>
  );
}
