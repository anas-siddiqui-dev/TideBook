import Link from "next/link";
import { Smartphone, Share, PlusSquare, CheckCircle2 } from "lucide-react";

export const metadata = {
  title: "Install TideBook on Android",
};

export default function InstallPwaPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 pb-24 space-y-8">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          <Smartphone className="h-3.5 w-3.5" />
          Progressive Web App
        </span>
        <h1 className="font-display text-3xl font-bold text-slate-950">
          Install TideBook on Your Phone
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          TideBook runs as an installable mobile app on Android Chrome and iOS Safari with standalone navigation and safe offline fallback.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3 shadow-sm">
          <h2 className="font-display text-lg font-bold text-slate-950">Android (Chrome)</h2>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700">
            <li>Open TideBook in Google Chrome on Android.</li>
            <li>Tap the <strong>Install</strong> banner or Chrome menu (⋮).</li>
            <li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Launch TideBook directly from your home screen in standalone app mode.</li>
          </ol>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3 shadow-sm">
          <h2 className="font-display text-lg font-bold text-slate-950">iPhone / iPad (Safari)</h2>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700">
            <li>Open TideBook in Safari.</li>
            <li className="flex items-center gap-1.5">
              Tap the <Share className="h-4 w-4 inline" /> <strong>Share</strong> button.
            </li>
            <li className="flex items-center gap-1.5">
              Select <PlusSquare className="h-4 w-4 inline" /> <strong>Add to Home Screen</strong>.
            </li>
          </ol>
        </div>
      </div>

      <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5 text-sm text-teal-950 flex items-start gap-3">
        <CheckCircle2 className="h-5 w-5 text-teal-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Offline Safety Guarantee</p>
          <p className="mt-1 text-teal-900/90">
            Static app shell resources are cached for quick loading, while private account data and live sea-condition telemetry are never served stale as live readings. When offline, TideBook clearly notifies you.
          </p>
        </div>
      </div>

      <Link
        href="/"
        className="inline-flex h-11 items-center rounded-xl bg-[#0A2540] px-5 text-sm font-semibold text-white hover:bg-[#113a63]"
      >
        Back to TideBook Home
      </Link>
    </div>
  );
}
