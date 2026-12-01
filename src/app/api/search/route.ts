import { NextResponse } from "next/server";
import { searchListings } from "@/lib/services/matching.service";
import type { ListingCategory } from "@/types/database";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const categoryParam = searchParams.get("category") ?? "all";
  const category = (
    ["all", "beach_hut", "boat", "jet_ski", "coastal_gear"].includes(categoryParam)
      ? categoryParam
      : "all"
  ) as ListingCategory | "all";

  const safetyParam = searchParams.get("safety") ?? "ALL";
  const safety = (
    ["GO", "CAUTION", "ALL"].includes(safetyParam) ? safetyParam : "ALL"
  ) as "GO" | "CAUTION" | "ALL";

  const sortParam = searchParams.get("sort") ?? "recommended";
  const sort = (
    ["recommended", "price_asc", "price_desc", "rating"].includes(sortParam)
      ? sortParam
      : "recommended"
  ) as "recommended" | "price_asc" | "price_desc" | "rating";

  const result = await searchListings({
    query: searchParams.get("q") ?? undefined,
    destinationId: searchParams.get("destinationId") ?? undefined,
    category,
    safety,
    guests: searchParams.get("guests") ? Number(searchParams.get("guests")) : undefined,
    maxPrice: searchParams.get("maxPrice") ? Number(searchParams.get("maxPrice")) : undefined,
    sort,
    page: searchParams.get("page") ? Number(searchParams.get("page")) : 1,
    pageSize: 9,
  });

  return NextResponse.json(result);
}
