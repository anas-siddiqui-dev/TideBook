import { NextResponse } from "next/server";
import { z } from "zod";
import { searchListings } from "@/lib/services/matching.service";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";
import type { ListingCategory } from "@/types/database";

const searchSchema = z.object({
  q: z.string().trim().max(200).optional(),
  category: z.enum(["all", "beach_hut", "boat", "jet_ski", "coastal_gear"]).default("all"),
  guests: z.coerce.number().int().min(1).max(100).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()).optional(),
  facility: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  startDate: z.string().date().optional(),
  endDate: z.string().date().optional(),
  sort: z.enum(["recommended", "price_asc", "price_desc", "rating"]).default("recommended"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
}).refine(
  (value) =>
    ((value.minPrice === undefined && value.maxPrice === undefined) || Boolean(value.currency)) &&
    (value.minPrice === undefined ||
      value.maxPrice === undefined ||
      value.minPrice <= value.maxPrice) &&
    ((value.startDate === undefined) === (value.endDate === undefined)),
  { message: "Budget filters require a currency and valid range; availability requires both dates." }
);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = {
    q: url.searchParams.get("q") || undefined,
    category: url.searchParams.get("category") || undefined,
    guests: url.searchParams.get("guests") || undefined,
    minPrice: url.searchParams.get("minPrice") || undefined,
    maxPrice: url.searchParams.get("maxPrice") || undefined,
    currency: url.searchParams.get("currency") || undefined,
    facility: url.searchParams.getAll("facility"),
    startDate: url.searchParams.get("startDate") || undefined,
    endDate: url.searchParams.get("endDate") || undefined,
    sort: url.searchParams.get("sort") || undefined,
    page: url.searchParams.get("page") || undefined,
  };
  const parsed = searchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid search filters." },
      { status: 400 }
    );
  }

  const localArea = getCustomerSearchArea(request.headers);
  if (!localArea) {
    return NextResponse.json(
      { error: "Set your current local area before searching. Worldwide results are not available." },
      { status: 428 }
    );
  }

  const category = parsed.data.category as ListingCategory | "all";
  const result = await searchListings({
    query: parsed.data.q,
    category,
    guests: parsed.data.guests,
    minPrice: parsed.data.minPrice,
    maxPrice: parsed.data.maxPrice,
    currency: parsed.data.currency,
    amenities: parsed.data.facility,
    startDate: parsed.data.startDate,
    endDate: parsed.data.endDate,
    localArea,
    sort: parsed.data.sort,
    page: parsed.data.page,
    pageSize: 9,
  });

  return NextResponse.json(result, { status: result.error ? 503 : 200 });
}
