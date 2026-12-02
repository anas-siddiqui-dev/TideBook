import Link from "next/link";
import { MapPin, Users, Star, Anchor, Waves, Umbrella, ShieldCheck, MessageCircle } from "lucide-react";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { formatCategorySingular, formatCurrency, formatPriceUnit } from "@/lib/utils";
import type { Listing } from "@/types/database";

interface ListingCardProps {
  listing: Listing;
  matchScore?: number;
  matchReasons?: string[];
}

export function ListingCard({ listing, matchScore, matchReasons }: ListingCardProps) {
  const publicVendor =
    listing.vendor && "public_contact_email" in listing.vendor ? listing.vendor : null;
  const coverImage =
    listing.images?.find((img) => img.is_cover)?.public_url ||
    listing.images?.[0]?.public_url ||
    (listing.category === "beach_hut"
      ? "/images/listing-beach-hut.jpg"
      : listing.category === "coastal_gear"
        ? "/images/listing-coastal-gear.jpg"
        : "/images/hero-yacht-1.jpg");

  const CategoryIcon =
    listing.category === "beach_hut"
      ? Umbrella
      : listing.category === "boat"
        ? Anchor
        : Waves;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all hover:border-slate-300">
      <Link
        href={`/listings/${listing.slug || listing.id}`}
        className="group/image block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B66F5]"
      >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0E5A68]">
        {coverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverImage}
            alt={listing.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-white/80 gap-2 p-4">
            <CategoryIcon className="h-10 w-10 opacity-85" />
            <span className="text-xs font-medium uppercase tracking-wider">
              {formatCategorySingular(listing.category)}
            </span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-slate-950/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
            {formatCategorySingular(listing.category)}
          </span>
          {matchScore !== undefined && (
            <span className="rounded-full bg-teal-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
              {matchScore}% match
            </span>
          )}
        </div>

        <div className="absolute top-3 right-3">
          <SafetyBadge
            status={listing.safety?.status ?? "UNAVAILABLE"}
            isLiveVerified={listing.safety?.is_live_verified}
            compact
          />
        </div>
      </div>
      </Link>

      <div className="flex flex-1 flex-col p-4 space-y-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 text-teal-700 shrink-0" />
              {listing.locality
                ? `${listing.locality}${listing.country_code ? `, ${listing.country_code}` : ""}`
                : listing.destination?.name || listing.meeting_point}
              {listing.distance_m != null && (
                <span className="ml-1 shrink-0">
                  · {(listing.distance_m / 1000).toFixed(1)} km
                </span>
              )}
            </span>
            {listing.review_count > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-slate-800 shrink-0">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {Number(listing.rating_avg).toFixed(1)} ({listing.review_count})
              </span>
            )}
          </div>
          <Link href={`/listings/${listing.slug || listing.id}`} className="block">
            <h3 className="font-display text-base font-bold text-slate-950 line-clamp-1 hover:text-[#3B66F5]">
              {listing.title}
            </h3>
          </Link>
          <p className="text-sm text-slate-600 line-clamp-2 leading-snug">{listing.summary}</p>
        </div>

        {matchReasons && matchReasons.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {matchReasons.slice(0, 2).map((reason) => (
              <span
                key={reason}
                className="rounded-lg bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-900"
              >
                {reason}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600">
            <Users className="h-3.5 w-3.5" /> Capacity: {listing.capacity}
          </span>
          {listing.vendor && (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600">
              <ShieldCheck className="h-3.5 w-3.5 text-[#3B66F5]" /> Verified Host
            </span>
          )}
        </div>

        <div className="mt-auto pt-2 border-t border-slate-100 flex items-center justify-between">
          <span className="inline-flex h-8 items-center rounded-full bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600">
            Pickup Dock
          </span>
          <div className="text-right">
            <span className="text-base font-bold text-slate-950">
              {formatCurrency(Number(listing.price_amount), listing.currency)}
            </span>
            <span className="text-xs text-slate-500">
              /{formatPriceUnit(listing.price_unit)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Link
            href={`/listings/${listing.slug || listing.id}`}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-[#3B66F5] px-2 text-xs font-bold text-white"
          >
            Book Now
          </Link>
          {publicVendor?.public_whatsapp_number ? (
            <a
              href={`https://wa.me/${publicVendor.public_whatsapp_number.replace(/\D/g, "")}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-2 text-xs font-semibold text-slate-800"
            >
              WhatsApp
            </a>
          ) : publicVendor?.public_contact_phone ? (
            <a
              href={`tel:${publicVendor.public_contact_phone}`}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-2 text-xs font-semibold text-slate-800"
            >
              Call Host
            </a>
          ) : publicVendor?.public_contact_email ? (
            <a
              href={`mailto:${publicVendor.public_contact_email}`}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-2 text-xs font-semibold text-slate-800"
            >
              Email Host
            </a>
          ) : (
            <span className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-2 text-center text-[11px] font-semibold text-slate-600">
              Contact private
            </span>
          )}
          <Link
            href="/agents"
            className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-slate-200 px-2 text-xs font-semibold text-slate-800"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Message
          </Link>
        </div>
      </div>
    </article>
  );
}
