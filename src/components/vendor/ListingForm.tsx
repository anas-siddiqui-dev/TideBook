"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, Trash2, CalendarOff, Save } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { ClientLocationMap } from "@/components/location/ClientLocationMap";
import type { Destination, Listing, ListingImage } from "@/types/database";

interface ListingFormProps {
  destinations: Destination[];
  initialListing?: Listing | null;
  initialBlockedDates?: Array<{
    id: string;
    blocked_date: string;
    reason: string;
    availability_status?: "available" | "blocked";
  }>;
}

export function ListingForm({
  destinations,
  initialListing,
  initialBlockedDates = [],
}: ListingFormProps) {
  const router = useRouter();
  const { notify } = useToast();
  const defaultDestination = destinations.find(
    (destination) => destination.id === initialListing?.destination_id
  ) ?? destinations.find((destination) => destination.country_code === "PK") ?? destinations[0];

  const [title, setTitle] = useState(initialListing?.title ?? "");
  const [category, setCategory] = useState(initialListing?.category ?? "beach_hut");
  const [destinationId, setDestinationId] = useState(
    initialListing?.destination_id ?? defaultDestination?.id ?? ""
  );
  const initialDestination = destinations.find(
    (destination) => destination.id === (initialListing?.destination_id ?? defaultDestination?.id)
  );
  const [currency, setCurrency] = useState(
    initialListing?.currency ?? initialDestination?.default_currency ?? "USD"
  );
  const [countryCode, setCountryCode] = useState(
    initialListing?.country_code ?? initialDestination?.country_code ?? ""
  );
  const [locality, setLocality] = useState(initialListing?.locality ?? "");
  const [adminArea, setAdminArea] = useState(initialListing?.admin_area ?? "");
  const [timeZone, setTimeZone] = useState(
    initialListing?.time_zone ?? initialDestination?.time_zone ?? ""
  );
  const [latitude, setLatitude] = useState<number | null>(initialListing?.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(initialListing?.longitude ?? null);
  const [summary, setSummary] = useState(initialListing?.summary ?? "");
  const [description, setDescription] = useState(initialListing?.description ?? "");
  const [priceAmount, setPriceAmount] = useState(
    String(initialListing?.price_amount ?? (initialDestination?.country_code === "PK" ? 30000 : 180))
  );
  const [priceUnit, setPriceUnit] = useState(initialListing?.price_unit ?? "day");
  const [capacity, setCapacity] = useState(
    String(initialListing?.capacity ?? (initialDestination?.country_code === "PK" ? 20 : 6))
  );
  const [minExp, setMinExp] = useState(initialListing?.min_experience_level ?? "beginner");
  const [meetingPoint, setMeetingPoint] = useState(initialListing?.meeting_point ?? "");
  const [amenitiesText, setAmenitiesText] = useState(
    (initialListing?.amenities ?? []).join(", ")
  );
  const [safetyGearText, setSafetyGearText] = useState(
    (initialListing?.safety_equipment ?? []).join(", ")
  );
  const [cancellationPolicy, setCancellationPolicy] = useState(
    initialListing?.cancellation_policy ??
      "Free cancellation up to 24 hours before departure or automatically if Sea Gate switches to NO-GO."
  );
  const [isAvailable, setIsAvailable] = useState(initialListing?.is_available ?? true);
  const [saving, setSaving] = useState(false);

  const [images, setImages] = useState<ListingImage[]>(initialListing?.images ?? []);
  const [uploading, setUploading] = useState(false);

  const [blockedDates, setBlockedDates] = useState(initialBlockedDates);
  const [newBlockedDate, setNewBlockedDate] = useState("");
  const [newBlockedReason, setNewBlockedReason] = useState("Maintenance / chartered");
  const [availabilityStatus, setAvailabilityStatus] = useState<"available" | "blocked">("blocked");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title,
        category,
        destination_id: destinationId,
        summary,
        description,
        price_amount: Number(priceAmount),
        price_unit: priceUnit,
        currency: currency.trim().toUpperCase(),
        capacity: Number(capacity),
        min_experience_level: minExp,
        amenities: amenitiesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        safety_equipment: safetyGearText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        cancellation_policy: cancellationPolicy,
        meeting_point: meetingPoint,
        is_available: isAvailable,
        country_code: countryCode.trim().toUpperCase() || null,
        locality: locality.trim() || null,
        admin_area: adminArea.trim() || null,
        latitude,
        longitude,
        time_zone: timeZone.trim() || null,
      };

      const url = initialListing
        ? `/api/vendor/listings/${initialListing.id}`
        : "/api/vendor/listings";
      const method = initialListing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not save listing", "error");
        return;
      }

      notify(
        initialListing ? "Listing updated!" : "Listing created! Upload photos below or manage in listings.",
        "success"
      );

      if (!initialListing && data.listing?.id) {
        router.push(`/vendor/listings/${data.listing.id}/edit`);
      } else {
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!initialListing || !e.target.files?.[0]) return;
    const file = e.target.files[0];
    const formData = new FormData();
    formData.append("file", file);
    formData.append("altText", title || "TideBook listing image");

    setUploading(true);
    try {
      const res = await fetch(`/api/vendor/listings/${initialListing.id}/images`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Image upload failed", "error");
        return;
      }
      setImages((prev) => [...prev, data.image]);
      notify("Image uploaded to Supabase Storage", "success");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteImage = async (imageId: string) => {
    if (!initialListing) return;
    const res = await fetch(
      `/api/vendor/listings/${initialListing.id}/images?imageId=${encodeURIComponent(imageId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setImages((prev) => prev.filter((img) => img.id !== imageId));
      notify("Image removed", "info");
    }
  };

  const handleAddBlock = async () => {
    if (!initialListing || !newBlockedDate) return;
    const res = await fetch(`/api/vendor/listings/${initialListing.id}/availability`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        blocked_date: newBlockedDate,
        reason: newBlockedReason,
        availability_status: availabilityStatus,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Could not block date", "error");
      return;
    }
    setBlockedDates((prev) => [...prev.filter((b) => b.blocked_date !== newBlockedDate), data.block]);
    setNewBlockedDate("");
    notify(availabilityStatus === "available" ? "Date marked available" : "Date blocked on calendar", "success");
  };

  const handleRemoveBlock = async (date: string) => {
    if (!initialListing) return;
    const res = await fetch(
      `/api/vendor/listings/${initialListing.id}/availability?date=${encodeURIComponent(date)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setBlockedDates((prev) => prev.filter((b) => b.blocked_date !== date));
      notify("Date unblocked", "info");
    }
  };

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSave}
        className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Listing Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="e.g. Hawke's Bay Sunset Cabana"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Listing["category"])}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            >
              <option value="beach_hut">Beach Hut</option>
              <option value="boat">Boat</option>
              <option value="jet_ski">Jet Ski</option>
              <option value="coastal_gear">Coastal Gear / Equipment</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Destination</label>
            <select
              value={destinationId}
              onChange={(e) => {
                const nextDestination = destinations.find((destination) => destination.id === e.target.value);
                setDestinationId(e.target.value);
                setCountryCode(nextDestination?.country_code ?? "");
                setTimeZone(nextDestination?.time_zone ?? "");
                setCurrency(nextDestination?.default_currency ?? "");
                setLocality(nextDestination?.locality ?? "");
                setAdminArea(nextDestination?.admin_area ?? "");
                setLatitude(null);
                setLongitude(null);
              }}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            >
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Price amount</label>
            <input
              type="number"
              min={1}
              value={priceAmount}
              onChange={(e) => setPriceAmount(e.target.value)}
              required
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Local currency (ISO 4217)
            </label>
            <input
              type="text"
              maxLength={3}
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              placeholder="USD"
              required
              aria-label="Listing currency"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm uppercase"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Prices stay in this currency; no exchange conversion is implied.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Price Unit</label>
            <select
              value={priceUnit}
              onChange={(e) => setPriceUnit(e.target.value as Listing["price_unit"])}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            >
              <option value="hour">Per Hour</option>
              <option value="half_day">Half Day</option>
              <option value="day">Full Day</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Max Capacity</label>
            <input
              type="number"
              min={1}
              max={100}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              required
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Minimum Experience Level
            </label>
            <select
              value={minExp}
              onChange={(e) => setMinExp(e.target.value as Listing["min_experience_level"])}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Meeting Point / Dock / Beach Access
            </label>
            <input
              type="text"
              value={meetingPoint}
              onChange={(e) => setMeetingPoint(e.target.value)}
              required
              placeholder="e.g. Hawke's Bay, Karachi, Pakistan"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City / Locality</label>
            <input
              type="text"
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State / Region</label>
            <input
              type="text"
              value={adminArea}
              onChange={(e) => setAdminArea(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Country ISO Code</label>
            <input
              type="text"
              maxLength={2}
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
              placeholder="US"
              required
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Local time zone (IANA)
            </label>
            <input
              type="text"
              value={timeZone}
              onChange={(e) => setTimeZone(e.target.value)}
              placeholder="America/New_York"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div className="sm:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Precise listing location
            </label>
            <ClientLocationMap
              latitude={
                latitude ??
                destinations.find((destination) => destination.id === destinationId)?.latitude ??
                0
              }
              longitude={
                longitude ??
                destinations.find((destination) => destination.id === destinationId)?.longitude ??
                0
              }
              label="Select listing location"
              onChange={(nextLatitude, nextLongitude) => {
                setLatitude(Number(nextLatitude.toFixed(6)));
                setLongitude(Number(nextLongitude.toFixed(6)));
              }}
            />
            <p className="text-xs text-slate-500">
              {latitude != null && longitude != null
                ? `Selected: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
                : "Choose the actual dock, launch point, or property entrance. Coordinates are not public until reviewed."}
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Short Summary</label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              required
              placeholder="Concise 1-sentence highlight shown on search cards"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Full Description
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Amenities (comma-separated)
            </label>
            <input
              type="text"
              value={amenitiesText}
              onChange={(e) => setAmenitiesText(e.target.value)}
              placeholder="Generator/Solar, Fresh Water, BBQ Area, Rooftop Terrace, AC"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Safety Equipment (comma-separated)
            </label>
            <input
              type="text"
              value={safetyGearText}
              onChange={(e) => setSafetyGearText(e.target.value)}
              placeholder="USCG Life jackets, VHF radio, First aid kit"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cancellation Policy
            </label>
            <input
              type="text"
              value={cancellationPolicy}
              onChange={(e) => setCancellationPolicy(e.target.value)}
              required
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600"
              />
              Listing is open for customer requests
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0A2540] px-5 text-sm font-semibold text-white hover:bg-[#113a63] cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : initialListing ? "Save Changes" : "Create Listing"}
        </button>
      </form>

      {initialListing && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Photos */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-950">Listing Photos</h2>
              <label className="inline-flex h-10 items-center gap-2 rounded-xl bg-teal-600 px-3.5 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer">
                <Upload className="h-4 w-4" />
                {uploading ? "Uploading..." : "Upload Photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadImage}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            </div>
            <p className="text-xs text-slate-500">JPEG, PNG, or WebP up to 5 MB.</p>
            <div className="grid grid-cols-2 gap-3">
              {images.map((img) => (
                <div key={img.id} className="relative rounded-xl overflow-hidden border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.public_url} alt={img.alt_text} className="aspect-[4/3] w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => handleDeleteImage(img.id)}
                    aria-label="Delete image"
                    className="absolute top-2 right-2 rounded-lg bg-slate-950/75 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {images.length === 0 && (
                <p className="col-span-2 text-xs text-slate-500 py-4 text-center">
                  No photos uploaded yet.
                </p>
              )}
            </div>
          </div>

          {/* Availability Blocks */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-950 flex items-center gap-2">
              <CalendarOff className="h-5 w-5 text-slate-500" />
              Availability Calendar
            </h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="date"
                value={newBlockedDate}
                onChange={(e) => setNewBlockedDate(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
              />
              <input
                type="text"
                value={newBlockedReason}
                onChange={(e) => setNewBlockedReason(e.target.value)}
                placeholder="Reason"
                className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
              />
              <select
                value={availabilityStatus}
                onChange={(e) => setAvailabilityStatus(e.target.value as "available" | "blocked")}
                aria-label="Availability action"
                className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
              >
                <option value="blocked">Block date</option>
                <option value="available">Mark available</option>
              </select>
              <button
                type="button"
                onClick={handleAddBlock}
                className="h-10 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white cursor-pointer"
              >
                Save Date
              </button>
            </div>
            <div className="space-y-2">
              {blockedDates.map((b) => (
                <div
                  key={b.blocked_date}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                >
                  <span>
                    <strong>{b.blocked_date}</strong> ·{" "}
                    {b.availability_status === "available" ? "Available" : "Blocked"} · {b.reason}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBlock(b.blocked_date)}
                    className="text-rose-600 font-semibold hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              ))}
              {blockedDates.length === 0 && (
                <p className="text-xs text-slate-500">
                  Without an explicit schedule, unblocked dates are open. Once you mark dates available,
                  customers can request only those dates; blocked dates always remain unavailable.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
