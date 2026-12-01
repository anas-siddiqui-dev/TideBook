"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { forgotPasswordSchema } from "@/lib/validators/auth";
import { useToast } from "@/components/ui/ToastProvider";

export default function ForgotPasswordPage() {
  const { notify } = useToast();
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (values: { email: string }) => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      notify("Supabase Auth is not configured.", "error");
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });

    if (error) {
      notify(error.message, "error");
      return;
    }

    setSent(true);
    notify("Password reset instructions sent if the account exists.", "success");
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 pb-24">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <h1 className="font-display text-2xl font-bold text-slate-950">Reset your password</h1>
        {sent ? (
          <div className="space-y-4 text-sm text-slate-700">
            <p>Check your inbox for a password reset link from TideBook.</p>
            <Link
              href="/login"
              className="inline-flex h-11 items-center rounded-xl bg-[#0A2540] px-4 text-sm font-semibold text-white"
            >
              Return to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="fp-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Account email
              </label>
              <input
                id="fp-email"
                type="email"
                {...register("email")}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 w-full rounded-xl bg-[#0A2540] text-sm font-semibold text-white hover:bg-[#113a63] cursor-pointer"
            >
              {isSubmitting ? "Sending..." : "Send reset link"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
