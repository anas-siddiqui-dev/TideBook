"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Users, ShieldAlert, ShieldX, CheckCircle2, Info } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { formatCurrency, formatPriceUnit, getCalendarDateInTimeZone } from "@/lib/utils";
import type { SafetyGrade } from "@/types/database";

interface BookingPanelProps {
  listingId: string;
  priceAmount: number;
  priceUnit: "hour" | "half_day" | "day";
  currency: string;
  maxCapacity: number;
  safetyStatus: SafetyGrade;
  blockedDates: string[];
  isSignedIn: boolean;
  stripeConfigured: boolean;
  destinationTimeZone?: string | null;
  defaultContact?: string;
}

export function BookingPanel({
  listingId,
  priceAmount,
  priceUnit,
  currency,
  maxCapacity,
  safetyStatus,
  blockedDates,
  isSignedIn,
  stripeConfigured,
  destinationTimeZone,
  defaultContact = "",
}: BookingPanelProps) {
  const router = useRouter();
  const { notify } = useToast();
  const today = getCalendarDateInTimeZone(destinationTimeZone);

  const [requestType, setRequestType] = useState<"booking" | "enquiry">(
    safetyStatus === "NO-GO" ? "enquiry" : "booking"
  );
  const [tripDate, setTripDate] = useState(today);
  const [endDate, setEndDate] = useState("");
  const [guestCount, setGuestCount] = useState(Math.min(2, maxCapacity));
  const [contactInfo, setContactInfo] = useState(defaultContact);
  const [budgetNote, setBudgetNote] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [safetyAck, setSafetyAck] = useState(safetyStatus === "GO");
  const [submitting, setSubmitting] = useState(false);

  const isNoGoBookingBlocked = safetyStatus === "NO-GO" && requestType === "booking";
  const isDateBlocked =
    blockedDates.includes(tripDate) ||
    (Boolean(endDate) &&
      blockedDates.some((d) => d >= tripDate && d <= endDate));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      router.push(`/login?next=/listings/${listingId}`);
      return;
    }

    if (isNoGoBookingBlocked) {
      notify("Immediate bookings are blocked during NO-GO sea conditions.", "error");
      return;
    }

    if (isDateBlocked) {
      notify("The operator has marked this date unavailable.", "error");
      return;
    }

    if (endDate && endDate < tripDate) {
      notify("End date must be on or after the trip date.", "error");
      return;
    }

    if (safetyStatus !== "GO" && !safetyAck) {
      notify("Please acknowledge the current sea-condition advisory first.", "error");
      return;
    }

    const noteParts = [
      contactInfo.trim() ? `Contact: ${contactInfo.trim()}` : "",
      budgetNote.trim() ? `Budget (${currency}): ${budgetNote.trim()}` : "",
      customerNotes.trim() ? `Requirements: ${customerNotes.trim()}` : "",
    ].filter(Boolean);

    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listing_id: listingId,
          request_type: requestType,
          trip_date: tripDate,
          end_date: endDate || null,
          guest_count: Number(guestCount),
          safety_acknowledged: safetyAck,
          customer_notes: noteParts.length ? noteParts.join("\n") : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not submit booking request", "error");
        return;
      }

      notify(
        `Request ${data.booking.reference_code} sent for operator approval!`,
        "success"
      );
      router.push("/bookings");
      router.refresh();
    } catch {
      notify("Network error submitting request", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-md space-y-5">
      <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
        <div>
          <span className="text-2xl font-bold text-slate-950">
            {formatCurrency(priceAmount, currency)}
          </span>
          <span className="text-sm text-slate-500"> /{formatPriceUnit(priceUnit)}</span>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          Operator Approval
        </span>
      </div>

      {safetyStatus === "NO-GO" && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 flex items-start gap-2.5">
          <ShieldX className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">NO-GO Sea Gate Active</p>
            <p className="mt-0.5 leading-relaxed">
              Standard bookings are gated while conditions exceed safe limits. You can still send a future-date enquiry to the operator.
            </p>
          </div>
        </div>
      )}

      {(safetyStatus === "CAUTION" || safetyStatus === "UNAVAILABLE") && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              {safetyStatus === "CAUTION" ? "CAUTION Advisory" : "Telemetry Unverified"}
            </p>
            <p className="mt-0.5 leading-relaxed">
              {safetyStatus === "CAUTION"
                ? "Elevated wind, wave, or swell conditions detected. Operator review and safety acknowledgment are required."
                : "Live telemetry has not been verified for this location. Confirm local conditions with the operator before departure."}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setRequestType("booking")}
            disabled={safetyStatus === "NO-GO"}
            className={`min-h-10 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              requestType === "booking"
                ? "bg-white text-slate-950 shadow-sm"
                : "text-slate-600 hover:text-slate-950"
            } disabled:opacity-45 disabled:cursor-not-allowed`}
          >
            Request Booking
          </button>
          <button
            type="button"
            onClick={() => setRequestType("enquiry")}
            className={`min-h-10 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              requestType === "enquiry"
                ? "bg-white text-slate-950 shadow-sm"
                : "text-slate-600 hover:text-slate-950"
            }`}
          >
            Send Enquiry
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="booking-date" className="block text-xs font-semibold text-slate-700 mb-1">
              Trip Date
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                id="booking-date"
                type="date"
                min={today}
                value={tripDate}
                onChange={(e) => setTripDate(e.target.value)}
                required
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Dates use the destination&apos;s local calendar
              {destinationTimeZone ? ` (${destinationTimeZone})` : ""}.
            </p>
            {isDateBlocked && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                Operator blocked this date. Choose another day.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="booking-end-date" className="block text-xs font-semibold text-slate-700 mb-1">
              End Date (optional)
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                id="booking-end-date"
                type="date"
                min={tripDate || today}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="booking-guests" className="block text-xs font-semibold text-slate-700 mb-1">
              Guests (max {maxCapacity})
            </label>
            <div className="relative">
              <Users className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                id="booking-guests"
                type="number"
                min={1}
                max={maxCapacity}
                value={guestCount}
                onChange={(e) => setGuestCount(Number(e.target.value))}
                required
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="booking-budget" className="block text-xs font-semibold text-slate-700 mb-1">
              Budget ({currency}, optional)
            </label>
            <input
              id="booking-budget"
              type="text"
              value={budgetNote}
              onChange={(e) => setBudgetNote(e.target.value)}
              placeholder={`e.g. ${priceAmount} ${currency}`}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="booking-contact" className="block text-xs font-semibold text-slate-700 mb-1">
            Contact phone or email for operator
          </label>
          <input
            id="booking-contact"
            type="text"
            value={contactInfo}
            onChange={(e) => setContactInfo(e.target.value)}
            placeholder="Phone number or email for arrival coordination"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="booking-notes" className="block text-xs font-semibold text-slate-700 mb-1">
            Requirements & trip notes
          </label>
          <textarea
            id="booking-notes"
            rows={3}
            value={customerNotes}
            onChange={(e) => setCustomerNotes(e.target.value)}
            placeholder="Share preferred launch time, experience level, or gear requirements..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm focus:border-teal-600 focus:bg-white focus:outline-none"
          />
        </div>

        {safetyStatus !== "GO" && (
          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={safetyAck}
              onChange={(e) => setSafetyAck(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
            />
            <span>
              I acknowledge the current <strong>{safetyStatus}</strong> status and understand departure remains subject to operator and harbor safety clearance.
            </span>
          </label>
        )}

        <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 flex items-start gap-2">
          <Info className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
          <span>
            {stripeConfigured
              ? "Guided booking: operator reviews sea conditions and confirms before settlement."
              : "Guided Operator Hold: no card is charged online. Your request goes directly to the operator for approval."}
          </span>
        </div>

        {isSignedIn ? (
          <button
            type="submit"
            disabled={submitting || isNoGoBookingBlocked || isDateBlocked}
            className="h-12 w-full rounded-2xl bg-[#0A2540] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#113a63] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting
              ? "Submitting..."
              : requestType === "enquiry"
                ? "Send Trip Enquiry"
                : "Request Operator Approval"}
          </button>
        ) : (
          <Link
            href={`/login?next=/listings/${listingId}`}
            className="flex h-12 w-full items-center justify-center rounded-2xl bg-[#0A2540] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#113a63]"
          >
            Sign in to Request Booking
          </Link>
        )}
      </form>
    </div>
  );
}
