import { NextResponse } from "next/server";
import { z } from "zod";
import {
  searchLocalHuts,
  validateLocalHutDateRange,
} from "@/lib/services/karachi-huts.service";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";

const searchSchema = z.object({
  minPrice: z.coerce.number().min(0).max(100_000_000).optional(),
  maxPrice: z.coerce.number().min(0).max(100_000_000).optional(),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()).optional(),
  guests: z.coerce.number().int().min(1).max(100).optional(),
  amenities: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  startDate: z.string().date().optional(),
  endDate: z.string().date().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
}).refine(
  (value) =>
    ((value.minPrice === undefined && value.maxPrice === undefined) || Boolean(value.currency)) &&
    (value.minPrice === undefined ||
      value.maxPrice === undefined ||
      value.minPrice <= value.maxPrice),
  { message: "Budget filters require a currency code and a valid price range." }
);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = searchSchema.safeParse({
    minPrice: searchParams.get("minPrice") || undefined,
    maxPrice: searchParams.get("maxPrice") || undefined,
    currency: searchParams.get("currency") || undefined,
    guests: searchParams.get("guests") || undefined,
    amenities: searchParams.getAll("amenity"),
    startDate: searchParams.get("startDate") || undefined,
    endDate: searchParams.get("endDate") || undefined,
    page: searchParams.get("page") || undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid local hut search filters." },
      { status: 400 }
    );
  }

  const dateError = validateLocalHutDateRange(parsed.data.startDate, parsed.data.endDate);
  if (dateError) return NextResponse.json({ error: dateError }, { status: 400 });

  const result = await searchLocalHuts(
    parsed.data,
    getCustomerSearchArea(request.headers)
  );
  if (!result.configured) {
    return NextResponse.json({ error: "Supabase is not configured for marketplace search." }, { status: 503 });
  }
  if (result.locationRequired) {
    return NextResponse.json(
      { error: "Set your current local area before searching nearby beach huts." },
      { status: 428 }
    );
  }
  return NextResponse.json(result, { status: result.error ? 503 : 200 });
}
