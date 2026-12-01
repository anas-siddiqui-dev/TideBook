"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Waves, Lock, Mail } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { loginSchema, type LoginInput } from "@/lib/validators/auth";
import { useToast } from "@/components/ui/ToastProvider";
import { getSafeInternalRedirectPath } from "@/lib/auth/redirect";
import { useI18n } from "@/lib/i18n";
import { LanguageSelector } from "@/components/layout/LanguageSelector";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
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
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      notify("Supabase Auth is not configured in .env.local yet.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error) {
        notify(error.message, "error");
        return;
      }

      notify("Signed in to TideBook", "success");
      router.push(
        roleChoice === "partner"
          ? "/provider"
          : getSafeInternalRedirectPath(searchParams.get("next"))
      );
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const signInWithGoogle = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      notify("Supabase Auth is not configured in .env.local yet.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set(
        "next",
        getSafeInternalRedirectPath(searchParams.get("next"))
      );
      callbackUrl.searchParams.set("role", roleChoice === "partner" ? "partner" : "customer");
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl.toString() },
      });

      if (error) notify(error.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5"
    >
      <div className="space-y-1 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0A2540] text-white">
          <Waves className="h-6 w-6" />
        </span>
        <h1 className="font-display text-2xl font-bold text-slate-950 pt-2">
          Sign in to TideBook
        </h1>
        <p className="text-sm text-slate-600">
          Access your saved coastal trips, booking requests, and portal tools.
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
          <button
            type="button"
            onClick={() => chooseRole("customer")}
            className="w-full rounded-2xl border border-slate-200 p-4 text-left hover:border-teal-600 hover:bg-teal-50"
          >
            <span className="block text-sm font-bold text-slate-950">{t("customer")}</span>
            <span className="mt-1 block text-xs text-slate-600">{t("customerDescription")}</span>
          </button>
          <button
            type="button"
            onClick={() => chooseRole("partner")}
            className="w-full rounded-2xl border border-slate-200 p-4 text-left hover:border-teal-600 hover:bg-teal-50"
          >
            <span className="block text-sm font-bold text-slate-950">{t("partner")}</span>
            <span className="mt-1 block text-xs text-slate-600">{t("partnerDescription")}</span>
          </button>
        </div>
      ) : (
        <>
      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
        <span className="font-semibold text-slate-700">
          {roleChoice === "partner" ? t("partner") : t("customer")}
        </span>
        <button type="button" onClick={() => setRoleChoice(null)} className="font-semibold text-teal-700">
          Change
        </button>
      </div>

      <div className="space-y-4">
        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={submitting}
          className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <span aria-hidden="true" className="font-bold text-base text-[#4285F4]">
            G
          </span>
          {submitting ? "Connecting..." : "Sign in with Google"}
        </button>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          <span>or sign in with email</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              {...register("email")}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
              Password
            </label>
            <Link href="/forgot-password" className="text-xs font-semibold text-teal-700 hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              {...register("password")}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="h-12 w-full rounded-2xl bg-[#0A2540] text-sm font-semibold text-white hover:bg-[#113a63] disabled:opacity-50 cursor-pointer"
      >
        {submitting ? "Signing in..." : "Sign in"}
      </button>

      <p className="text-center text-xs text-slate-600">
        New to TideBook?{" "}
        <Link href="/register" className="font-semibold text-teal-700 hover:underline">
          Create a customer account
        </Link>
      </p>
      </>
      )}
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12 pb-24">
      <Suspense fallback={<div className="h-96 rounded-3xl bg-slate-100 animate-pulse" />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
