"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

export function SaveListingButton({
  listingId,
  initialSaved,
  isSignedIn,
}: {
  listingId: string;
  initialSaved: boolean;
  isSignedIn: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [loading, setLoading] = useState(false);
  const { notify } = useToast();
  const router = useRouter();

  if (!isSignedIn) {
    return (
      <Link
        href={`/login?next=/listings/${listingId}`}
        className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        <Heart className="h-4 w-4" />
        Save trip
      </Link>
    );
  }

  const toggle = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listing_id: listingId }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not update saved list", "error");
      } else {
        setSaved(Boolean(data.saved));
        notify(data.saved ? "Saved to your trips" : "Removed from saved trips", "success");
        router.refresh();
      }
    } catch {
      notify("Network error updating saved list", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={loading}
      aria-pressed={saved}
      className={`inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors cursor-pointer ${
        saved
          ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      <Heart className={`h-4 w-4 ${saved ? "fill-rose-600 text-rose-600" : ""}`} />
      {saved ? "Saved" : "Save trip"}
    </button>
  );
}
