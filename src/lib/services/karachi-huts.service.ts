import { searchListings } from "@/lib/services/matching.service";
import type { LocalSearchArea } from "@/lib/services/customer-location.service";
import { getCalendarDateInTimeZone } from "@/lib/utils";

export interface LocalHutSearch {
  minPrice?: number;
  maxPrice?: number;
  currency?: string;
  guests?: number;
  amenities: string[];
  startDate?: string;
  endDate?: string;
  page?: number;
}

export async function searchLocalHuts(
  filters: LocalHutSearch,
  localArea: LocalSearchArea | null
) {
  const result = await searchListings({
    category: "beach_hut",
    localArea,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    currency: filters.currency,
    guests: filters.guests,
    amenities: filters.amenities,
    startDate: filters.startDate,
    endDate: filters.endDate,
    page: filters.page,
    pageSize: 12,
    sort: "price_asc",
  });

  return {
    configured: result.configured,
    error: result.error,
    locationRequired: result.locationRequired,
    listings: result.items,
    total: result.total,
  };
}

export function validateLocalHutDateRange(startDate?: string, endDate?: string) {
  if (!startDate && !endDate) return null;
  if (!startDate || !endDate) return "Choose both start and end dates.";

  const parseDate = (value: string) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
      ? date
      : null;
  };
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (!start || !end) return "Choose valid calendar dates.";
  if (end < start) return "End date must be on or after the start date.";
  if (startDate < getCalendarDateInTimeZone("UTC")) {
    return "Choose future dates.";
  }
  const span = (end.getTime() - start.getTime()) / 86_400_000;
  if (span > 30) return "Date ranges are limited to 31 calendar days.";
  return null;
}
