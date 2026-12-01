import Link from "next/link";
import { Database, AlertTriangle } from "lucide-react";
import type { IntegrationStatus } from "@/lib/env";

export function SetupBanner({ status }: { status: IntegrationStatus }) {
  if (status.supabaseConfigured) return null;

  return (
    <div
      role="region"
      aria-label="Database configuration notice"
      className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 text-amber-950 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-amber-100 p-2 text-amber-800 shrink-0">
          <Database className="w-5 h-5" />
        </div>
        <div className="space-y-1.5 text-sm">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            Supabase backend is not yet connected in this environment
          </p>
          <p className="text-amber-900/90 leading-relaxed">
            TideBook never uses fake database records or fabricated live safety readings. Configure{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-mono">
              .env.local
            </code>{" "}
            from{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-mono">
              .env.example
            </code>{" "}
            and run the SQL migrations in{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-mono">
              supabase/migrations/
            </code>
            . Missing keys:{" "}
            <span className="font-mono text-xs">{status.missingRequired.join(", ")}</span>.
          </p>
          <div className="pt-1">
            <Link
              href="/api/health"
              className="inline-flex items-center text-xs font-semibold text-amber-900 underline underline-offset-4 hover:text-amber-700"
            >
              Inspect live environment health JSON →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
