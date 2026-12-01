export const metadata = {
  title: "Privacy Policy",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 pb-24 space-y-5">
      <h1 className="font-display text-3xl font-bold text-slate-950">TideBook Privacy Policy</h1>
      <p className="text-sm text-slate-600 leading-relaxed">
        TideBook stores only the account profile, emergency contact, booking request, and operator listing details necessary to coordinate coastal trips safely.
      </p>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 text-sm text-slate-700 leading-relaxed">
        <h2 className="font-bold text-slate-950">Data & Security</h2>
        <p>
          Authentication and row-level authorization are enforced via Supabase Auth and PostgreSQL Row Level Security. Private account records are never cached by the offline service worker.
        </p>
        <h2 className="font-bold text-slate-950 pt-2">Notifications</h2>
        <p>
          Booking status updates and sea-condition alerts are stored in-app. Email notifications are dispatched only when an email provider is configured and enabled in your profile settings.
        </p>
      </div>
    </div>
  );
}
