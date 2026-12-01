export const metadata = {
  title: "Terms of Service",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 pb-24 space-y-5">
      <h1 className="font-display text-3xl font-bold text-slate-950">TideBook Terms of Service</h1>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 text-sm text-slate-700 leading-relaxed">
        <h2 className="font-bold text-slate-950">Sea-Condition Safety Gating</h2>
        <p>
          TideBook provides GO, CAUTION, and NO-GO indicators using configured rules and marine telemetry sources. Sea conditions can change rapidly; travelers and operators remain responsible for complying with local Coast Guard and harbor master directives.
        </p>
        <h2 className="font-bold text-slate-950 pt-2">Guided Bookings</h2>
        <p>
          All reservations on TideBook follow operator approval. When an online payment processor is not configured, bookings are held pending operator confirmation without online card charges.
        </p>
      </div>
    </div>
  );
}
