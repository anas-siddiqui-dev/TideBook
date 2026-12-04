import Link from "next/link";
import { Waves } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-slate-950 text-slate-300 pb-24 md:pb-12 pt-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center gap-2 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
                <Waves className="h-5 w-5" />
              </span>
              <span className="font-display text-lg font-bold">TideBook</span>
            </Link>
            <p className="text-sm text-slate-400 leading-relaxed">
              Coastal trip planning and sea-condition safety gating for beach huts, boats, and jet skis with operator-approved booking.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
              Travelers
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/explore" className="hover:text-white transition-colors">
                  Explore Coastal Trips
                </Link>
              </li>
              <li>
                <Link href="/safety" className="hover:text-white transition-colors">
                  Sea-Condition Gate
                </Link>
              </li>
              <li>
                <Link href="/saved" prefetch={false} className="hover:text-white transition-colors">
                  Saved Trips
                </Link>
              </li>
              <li>
                <Link href="/bookings" prefetch={false} className="hover:text-white transition-colors">
                  Bookings & Enquiries
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
              Operators & Safety
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/vendor/register" prefetch={false} className="hover:text-white transition-colors">
                  Become a TideBook Operator
                </Link>
              </li>
              <li>
                <Link href="/vendor" prefetch={false} className="hover:text-white transition-colors">
                  Operator Dashboard
                </Link>
              </li>
              <li>
                <Link href="/safety#rules" className="hover:text-white transition-colors">
                  GO / CAUTION / NO-GO Criteria
                </Link>
              </li>
              <li>
                <Link href="/install" className="hover:text-white transition-colors">
                  Install Android App (PWA)
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-3">
              Legal & Trust
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/legal/terms" className="hover:text-white transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/legal/privacy" className="hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/api/health" className="hover:text-white transition-colors">
                  System & Telemetry Status
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} TideBook. Built with transparent marine safety gating.</p>
          <p>Always follow local harbor master advisories in addition to app telemetry.</p>
        </div>
      </div>
    </footer>
  );
}
