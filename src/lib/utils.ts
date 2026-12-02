import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ListingCategory, SafetyGrade } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(
  amount: number,
  currency = "USD",
  locale = "en"
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency.toUpperCase()} ${Math.round(amount)}`;
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function formatCategoryLabel(category: ListingCategory | "all"): string {
  switch (category) {
    case "beach_hut":
      return "Beach Huts";
    case "boat":
      return "Boats & Charters";
    case "jet_ski":
      return "Jet Skis";
    case "coastal_gear":
      return "Coastal Gear";
    case "all":
      return "All Categories";
  }
}

export function formatCategorySingular(category: ListingCategory): string {
  switch (category) {
    case "beach_hut":
      return "Beach Hut";
    case "boat":
      return "Boat";
    case "jet_ski":
      return "Jet Ski";
    case "coastal_gear":
      return "Coastal Gear";
  }
}

export function formatPriceUnit(unit: "hour" | "half_day" | "day"): string {
  switch (unit) {
    case "hour":
      return "hr";
    case "half_day":
      return "half day";
    case "day":
      return "day";
  }
}

export function formatTimestamp(
  iso: string | null | undefined,
  timeZone?: string | null,
  locale = "en"
): string {
  if (!iso) return "Not yet verified";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  const options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    ...(timeZone ? { timeZone } : {}),
  };
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, {
      ...options,
      timeZone: "UTC",
    }).format(date);
  }
}

export function getCalendarDateInTimeZone(
  timeZone?: string | null,
  date = new Date()
): string {
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  };
  try {
    const parts = new Intl.DateTimeFormat("en-CA", options).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((item) => item.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
}

export function getSafetyBadgeMeta(status: SafetyGrade) {
  switch (status) {
    case "GO":
      return {
        label: "GO",
        headline: "Safe sea conditions",
        bg: "bg-emerald-50 border-emerald-200 text-emerald-800",
        dot: "bg-emerald-500",
        solid: "bg-emerald-600 text-white",
      };
    case "CAUTION":
      return {
        label: "CAUTION",
        headline: "Elevated sea conditions",
        bg: "bg-amber-50 border-amber-200 text-amber-900",
        dot: "bg-amber-500",
        solid: "bg-amber-500 text-slate-950",
      };
    case "NO-GO":
      return {
        label: "NO-GO",
        headline: "Unsafe for departure",
        bg: "bg-rose-50 border-rose-200 text-rose-800",
        dot: "bg-rose-600",
        solid: "bg-rose-600 text-white",
      };
    case "UNAVAILABLE":
    default:
      return {
        label: "UNAVAILABLE",
        headline: "Telemetry unverified",
        bg: "bg-slate-100 border-slate-300 text-slate-700",
        dot: "bg-slate-400",
        solid: "bg-slate-600 text-white",
      };
  }
}

export function generateReferenceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "TB-";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
