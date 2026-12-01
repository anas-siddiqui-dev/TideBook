"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { resetPasswordSchema } from "@/lib/validators/auth";
import { useToast } from "@/components/ui/ToastProvider";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { notify } = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ password: string; confirmPassword: string }>({
    resolver: zodResolver(resetPasswordSchema),
  });

  const onSubmit = async (values: { password: string }) => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      notify("Supabase Auth is not configured.", "error");
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: values.password });
    if (error) {
      notify(error.message, "error");
      return;
    }

    notify("Password updated successfully.", "success");
    router.push("/account");
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 pb-24">
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-4"
      >
        <h1 className="font-display text-2xl font-bold text-slate-950">Set a new password</h1>
        <div>
          <label htmlFor="rp-pass" className="block text-xs font-semibold text-slate-700 mb-1">
            New password
          </label>
          <input
            id="rp-pass"
            type="password"
            {...register("password")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
          {errors.password && (
            <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
          )}
        </div>
        <div>
          <label htmlFor="rp-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
            Confirm password
          </label>
          <input
            id="rp-confirm"
            type="password"
            {...register("confirmPassword")}
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword.message}</p>
          )}
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="h-11 w-full rounded-xl bg-[#0A2540] text-sm font-semibold text-white cursor-pointer"
        >
          {isSubmitting ? "Updating..." : "Update password"}
        </button>
      </form>
    </div>
  );
}
