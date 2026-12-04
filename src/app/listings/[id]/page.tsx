import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import {
  MapPin,
  Users,
  ShieldCheck,
  Check,
  Clock,
  Anchor,
  Star,
  AlertTriangle,
  Waves,
} from "lucide-react";
import { getListingDetailByIdOrSlug } from "@/lib/services/listing.service";
import { getCurrentAuthContext } from "@/lib/services/auth.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getIntegrationStatus } from "@/lib/env";
import { SafetyBadge } from "@/components/ui/SafetyBadge";
import { BookingPanel } from "@/components/listings/BookingPanel";
import { SaveListingButton } from "@/components/listings/SaveListingButton";
import { formatCategorySingular, formatTimestamp } from "@/lib/utils";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";

export const dynamic = "force-dynamic";

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const localArea = getCustomerSearchArea(await headers());
  const [{ configured, locationRequired, listing, reviews, blockedDates }, auth] = await Promise.all([
    getListingDetailByIdOrSlug(id, localArea),
    getCurrentAuthContext(),
  ]);

  if (!configured) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold">Database Not Connected</h1>
        <p className="text-sm text-slate-600">
          Connect Supabase environment variables in <code>.env.local</code> to load listing details.
        </p>
        <Link href="/explore" className="text-sm font-semibold text-teal-700 underline">
          Back to Explore
        </Link>
      </div>
    );
  }

  if (locationRequired) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold">Set your local area</h1>
        <p className="text-sm text-slate-600">
          This listing can only be viewed when it is within your current local marketplace area.
          Set your location from Explore; TideBook will not show worldwide listings as a fallback.
        </p>
        <Link href="/explore" className="text-sm font-semibold text-teal-700 underline">
          Set location and explore
        </Link>
      </div>
    );
  }

  if (!listing) {
    notFound();
  }

  let isSaved = false;
  if (auth) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase
        .from("saved_items")
        .select("id")
        .eq("user_id", auth.userId)
        .eq("listing_id", listing.id)
        .maybeSingle();
      isSaved = Boolean(data);
    }
  }

  const integrationStatus = getIntegrationStatus();
  const safety = listing.safety;
  const safetyGrade = safety?.status ?? "UNAVAILABLE";
  const images = listing.images ?? [];
  const publicVendor =
    listing.vendor && "public_contact_email" in listing.vendor ? listing.vendor : null;
  const directContactHref = publicVendor?.public_whatsapp_number
    ? `https://wa.me/${publicVendor.public_whatsapp_number.replace(/\D/g, "")}`
    : publicVendor?.public_contact_phone
      ? `tel:${publicVendor.public_contact_phone}`
      : publicVendor?.public_contact_email
        ? `mailto:${publicVendor.public_contact_email}`
        : null;
  const blockedDateStrings = (blockedDates as Array<{ blocked_date: string }>).map(
    (b) => b.blocked_date
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-32 md:pb-24 space-y-8">
      <div className="md:hidden -mx-4 -mt-6 h-14 bg-[#0E5A68]" />
      {/* Breadcrumb & Save */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="text-xs sm:text-sm text-slate-500 flex items-center gap-2">
          <Link href="/explore" className="hover:text-slate-900">
            Explore
          </Link>
          <span>/</span>
          {listing.destination && (
            <>
              <Link
                href={`/destinations/${listing.destination.slug}`}
                className="hover:text-slate-900"
              >
                {listing.destination.name}
              </Link>
              <span>/</span>
            </>
          )}
          <span className="text-slate-900 font-medium truncate max-w-48 sm:max-w-xs">
            {listing.title}
          </span>
        </nav>

        <SaveListingButton
          listingId={listing.id}
          initialSaved={isSaved}
          isSignedIn={Boolean(auth)}
        />
      </div>

      {/* Image Gallery */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 aspect-[16/10] overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A2540] to-[#0D9488] flex items-center justify-center">
          {images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={images[0].public_url}
              alt={images[0].alt_text || listing.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="text-white/80 text-center space-y-2 p-6">
              <Waves className="mx-auto h-12 w-12" />
              <p className="text-sm font-medium">
                {formatCategorySingular(listing.category)} · No operator photo uploaded yet
              </p>
            </div>
          )}
        </div>
        {images.length > 1 && (
          <div className="grid grid-cols-2 md:grid-cols-1 gap-3">
            {images.slice(1, 3).map((img) => (
              <div key={img.id} className="aspect-[16/10] overflow-hidden rounded-2xl bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.public_url}
                  alt={img.alt_text || listing.title}
                  className="h-full w-full object-cover"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Content + Booking Sidebar */}
      <div className="-mx-4 mt-[-1rem] grid grid-cols-1 gap-8 rounded-t-3xl bg-white px-4 pt-6 items-start md:mx-0 md:mt-0 md:rounded-none md:px-0 md:pt-0 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-8">
          {/* Header */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                {formatCategorySingular(listing.category)}
              </span>
              <SafetyBadge
                status={safetyGrade}
                isLiveVerified={safety?.is_live_verified}
              />
              {listing.review_count > 0 && (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-slate-800">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {Number(listing.rating_avg).toFixed(1)} ({listing.review_count} reviews)
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-950">
              {listing.title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-teal-700" />
                {listing.destination?.name} · {listing.meeting_point}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-teal-700" />
                Up to {listing.capacity} guests
              </span>
              <span className="inline-flex items-center gap-1.5 capitalize">
                <Anchor className="h-4 w-4 text-teal-700" />
                Min level: {listing.min_experience_level}
              </span>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex h-9 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">
                Capacity: {listing.capacity} Persons
              </span>
              <span className="inline-flex h-9 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">
                {formatCategorySingular(listing.category)}
              </span>
              <span className="inline-flex h-9 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700">
                Pickup Dock
              </span>
              {listing.vendor && (
                <span className="inline-flex h-9 items-center rounded-full bg-blue-50 px-3 text-xs font-semibold text-[#3158d8]">
                  Verified Host
                </span>
              )}
            </div>
          </div>

          {/* Live Sea-Condition Gate Detail Card */}
          <section
            aria-labelledby="sea-gate-detail"
            className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="sea-gate-detail" className="font-display text-lg font-bold text-slate-950">
                Sea-Condition Safety Gate
              </h2>
              <SafetyBadge
                status={safetyGrade}
                isLiveVerified={safety?.is_live_verified}
              />
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              {safety?.explanation ??
                "No live marine telemetry has been recorded for this destination and category yet."}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-slate-50 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Wind</p>
                <p className="text-base font-bold text-slate-950 mt-0.5">
                  {safety?.wind_knots != null ? `${safety.wind_knots} kt` : "Unavailable"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Wave Height</p>
                <p className="text-base font-bold text-slate-950 mt-0.5">
                  {safety?.wave_meters != null ? `${safety.wave_meters} m` : "Unavailable"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Swell</p>
                <p className="text-base font-bold text-slate-950 mt-0.5">
                  {safety?.swell_meters != null ? `${safety.swell_meters} m` : "Unavailable"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Water Temp</p>
                <p className="text-base font-bold text-slate-950 mt-0.5">
                  {safety?.water_temp_c != null ? `${safety.water_temp_c} °C` : "Unavailable"}
                </p>
              </div>
            </div>

            {safety?.warnings && safety.warnings.length > 0 && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 space-y-1">
                <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  Active Warnings
                </p>
                <ul className="list-disc pl-5 text-xs text-amber-950 space-y-0.5">
                  {safety.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-2xl bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1">
              <p>
                <strong>Recommended action:</strong>{" "}
                {safety?.recommended_action ??
                  "Verify local harbor advisories directly before departure."}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-1">
                <span>Source: {safety?.source_name ?? "Not configured"}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Updated: {formatTimestamp(
                    safety?.observed_at || safety?.created_at,
                    listing.time_zone ?? listing.destination?.time_zone
                  )}
                </span>
              </div>
            </div>
          </section>

          {/* Description */}
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold text-slate-950">About this trip</h2>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
              {listing.description}
            </p>
          </section>

          {/* Facilities & Safety Equipment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-950">
                Amenities & Facilities
              </h3>
              {listing.amenities.length > 0 ? (
                <ul className="space-y-2 text-sm text-slate-700">
                  {listing.amenities.map((a) => (
                    <li key={a} className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-teal-600 shrink-0" />
                      {a}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No additional amenities listed.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-950">
                Included Safety Equipment
              </h3>
              {listing.safety_equipment.length > 0 ? (
                <ul className="space-y-2 text-sm text-slate-700">
                  {listing.safety_equipment.map((eq) => (
                    <li key={eq} className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      {eq}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">
                  Operator provides standard coastal safety gear on arrival.
                </p>
              )}
            </div>
          </div>

          {/* Operator & Cancellation Policy */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-950">
              Verified Local Operator
            </h3>
            {publicVendor && (
              <div className="text-sm text-slate-700 space-y-1">
                <p className="font-semibold text-slate-950">{publicVendor.business_name}</p>
                <p className="text-xs text-slate-500">
                  {publicVendor.base_location
                    ? `Base: ${publicVendor.base_location}`
                    : "Exact operator location is private"}
                </p>
                {publicVendor.description && (
                  <p className="text-sm text-slate-600 pt-1">{publicVendor.description}</p>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  {publicVendor.public_contact_email && (
                    <a
                      href={`mailto:${publicVendor.public_contact_email}`}
                      className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Email host
                    </a>
                  )}
                  {publicVendor.public_contact_phone && (
                    <a
                      href={`tel:${publicVendor.public_contact_phone}`}
                      className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Call host
                    </a>
                  )}
                  {publicVendor.public_whatsapp_number && (
                    <a
                      href={`https://wa.me/${publicVendor.public_whatsapp_number.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800"
                    >
                      WhatsApp
                    </a>
                  )}
                  {publicVendor.public_pickup_location && (
                    <span className="inline-flex h-9 items-center rounded-lg bg-slate-50 px-3 text-xs text-slate-700">
                      Pickup: {publicVendor.public_pickup_location}
                    </span>
                  )}
                  {!publicVendor.public_contact_email &&
                    !publicVendor.public_contact_phone &&
                    !publicVendor.public_whatsapp_number && (
                      <span className="text-xs text-slate-500">
                        Direct contact details are private. Send an enquiry to the operator.
                      </span>
                    )}
                </div>
              </div>
            )}
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
              <strong>Cancellation Policy:</strong> {listing.cancellation_policy}
            </div>
          </div>

          {/* Reviews */}
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold text-slate-950">
              Traveler Reviews ({reviews.length})
            </h2>
            {reviews.length > 0 ? (
              <div className="space-y-3">
                {(reviews as Array<{ id: string; rating: number; comment: string; created_at: string; author?: { full_name?: string } }>).map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">
                        {rev.author?.full_name || "Verified Traveler"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {rev.rating}/5
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">{rev.comment}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No traveler reviews yet for this listing.</p>
            )}
          </section>
        </div>

        {/* Sticky Booking Panel */}
        <aside id="booking" className="lg:col-span-5 lg:sticky lg:top-24">
          <BookingPanel
            listingId={listing.id}
            priceAmount={Number(listing.price_amount)}
            priceUnit={listing.price_unit}
            currency={listing.currency}
            maxCapacity={listing.capacity}
            safetyStatus={safetyGrade}
            blockedDates={blockedDateStrings}
            isSignedIn={Boolean(auth)}
            stripeConfigured={integrationStatus.stripeConfigured}
            destinationTimeZone={listing.time_zone ?? listing.destination?.time_zone}
            defaultContact={auth?.profile.phone || auth?.email || ""}
          />
        </aside>
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white px-3 pb-safe pt-3 md:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-2">
            <div className="min-w-0 flex-1 px-1">
              <p className="text-lg font-bold text-slate-950">
                {listing.currency} {Number(listing.price_amount).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500">per {listing.price_unit.replace("_", " ")}</p>
            </div>
            {directContactHref && (
              <a
                href={directContactHref}
                target={directContactHref.startsWith("https://") ? "_blank" : undefined}
                rel={directContactHref.startsWith("https://") ? "noreferrer" : undefined}
                className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-800"
              >
                Contact
              </a>
            )}
            <a
              href="#booking"
              className="inline-flex h-12 items-center justify-center rounded-xl bg-[#0E5A68] px-5 text-xs font-bold text-white"
            >
              Book Now
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
