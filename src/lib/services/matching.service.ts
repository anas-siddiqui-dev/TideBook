import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  LOCAL_SEARCH_RADIUS_METERS,
  type LocalSearchArea,
} from "@/lib/services/customer-location.service";
import { getLiveListingSafetyStatus } from "@/lib/services/safety.service";
import type {
  Destination,
  ExperienceLevel,
  Listing,
  ListingCategory,
  PublicVendor,
} from "@/types/database";

export interface SearchListingsParams {
  query?: string;
  destinationId?: string;
  listingId?: string;
  category?: ListingCategory | "all";
  guests?: number;
  minPrice?: number;
  maxPrice?: number;
  currency?: string;
  amenities?: string[];
  startDate?: string;
  endDate?: string;
  localArea?: LocalSearchArea | null;
  sort?: "recommended" | "price_asc" | "price_desc" | "rating";
  page?: number;
  pageSize?: number;
}

export interface SmartMatchInput {
  intentText?: string;
  destinationId?: string;
  category?: ListingCategory | "all";
  guests?: number;
  maxBudget?: number;
  currency?: string;
  experienceLevel?: ExperienceLevel;
  localArea?: LocalSearchArea | null;
}

export interface MatchedListing extends Listing {
  matchScore: number;
  matchReasons: string[];
  bookingBlockedBySafety: boolean;
}

const MARKETPLACE_UNAVAILABLE_MESSAGE =
  "Marketplace search is unavailable. Check database connectivity and apply pending Supabase migrations.";

const EXP_RANK: Record<ExperienceLevel, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
};

export async function searchListings(params: SearchListingsParams) {
  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return {
      configured: false,
      error: null,
      items: [] as Listing[],
      total: 0,
      page: 1,
      totalPages: 1,
      destinations: [] as Destination[],
      locationRequired: !params.localArea,
    };
  }

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(24, Math.max(1, params.pageSize ?? 9));
  const currency = params.currency?.trim();
  if (currency && !/^[A-Za-z]{3}$/.test(currency)) {
    throw new Error("Currency filter must be a three-letter ISO 4217 code.");
  }
  if (
    (params.maxPrice !== undefined &&
      (!Number.isFinite(params.maxPrice) || params.maxPrice < 0 || !currency)) ||
    (params.minPrice !== undefined &&
      (!Number.isFinite(params.minPrice) || params.minPrice < 0 || !currency)) ||
    (params.minPrice !== undefined &&
      params.maxPrice !== undefined &&
      params.minPrice > params.maxPrice)
  ) {
    throw new Error("A valid currency code is required with a valid price range.");
  }
  if ((params.startDate === undefined) !== (params.endDate === undefined)) {
    throw new Error("Select both a start and end date.");
  }

  const destinationsPromise = supabase
    .from("destinations")
    .select("*")
    .eq("is_active", true)
    .order("name");
  if (!params.localArea) {
    const { data: destinations, error } = await destinationsPromise;
    if (error) {
      console.error("Destination list query failed", { errorCode: error.code });
    }
    return {
      configured: true,
      error: error ? MARKETPLACE_UNAVAILABLE_MESSAGE : null,
      items: [] as Listing[],
      total: 0,
      page,
      totalPages: 1,
      destinations: (destinations ?? []) as Destination[],
      locationRequired: true,
    };
  }

  const [destinationsRes, searchRes] = await Promise.all([
    destinationsPromise,
    supabase.rpc("search_local_listings", {
      p_query: params.query?.trim() || null,
      p_destination_id:
        params.destinationId && params.destinationId !== "all"
          ? params.destinationId
          : null,
      p_latitude: params.localArea.latitude,
      p_longitude: params.localArea.longitude,
      p_radius_m: LOCAL_SEARCH_RADIUS_METERS,
      p_listing_id: params.listingId ?? null,
      p_category: params.category && params.category !== "all" ? params.category : null,
      p_min_capacity: params.guests && params.guests > 0 ? params.guests : null,
      p_min_price: params.minPrice ?? null,
      p_max_price: params.maxPrice ?? null,
      p_currency: currency?.toUpperCase() || null,
      p_amenities: params.amenities ?? [],
      p_start_date: params.startDate ?? null,
      p_end_date: params.endDate ?? null,
      p_safety: "ALL",
      p_sort: params.sort ?? "recommended",
      p_page: page,
      p_page_size: pageSize,
    }),
  ]);
  if (destinationsRes.error || searchRes.error) {
    console.error("Public marketplace search failed", {
      destinationErrorCode: destinationsRes.error?.code,
      searchErrorCode: searchRes.error?.code,
    });
    return {
      configured: true,
      error: MARKETPLACE_UNAVAILABLE_MESSAGE,
      items: [] as Listing[],
      total: 0,
      page,
      totalPages: 1,
      destinations: (destinationsRes.data ?? []) as Destination[],
      locationRequired: false,
    };
  }

  const orderedMatches = (searchRes.data ?? []) as Array<{
    listing_id: string;
    distance_m: number | null;
    total_count: number;
  }>;
  const ids = orderedMatches.map((match) => match.listing_id);
  const total = Number(orderedMatches[0]?.total_count ?? 0);

  let items: Listing[] = [];
  if (ids.length > 0) {
    const { data: listingRows, error: listingsError } = await supabase
      .from("public_listings")
      .select("*, destination:destinations(*), images:listing_images(*)")
      .in("id", ids);
    if (listingsError) {
      console.error("Public listing details query failed", { errorCode: listingsError.code });
      return {
        configured: true,
        error: MARKETPLACE_UNAVAILABLE_MESSAGE,
        items: [] as Listing[],
        total: 0,
        page,
        totalPages: 1,
        destinations: (destinationsRes.data ?? []) as Destination[],
        locationRequired: false,
      };
    }

    const listingRowsTyped = (listingRows ?? []) as Listing[];
    const vendorIds = [...new Set(listingRowsTyped.map((listing) => listing.vendor_id))];
    const [
      { data: locationRows, error: locationError },
      { data: vendors, error: vendorsError },
    ] =
      await Promise.all([
        supabase.from("listings").select("id, latitude, longitude, location_verified").in("id", ids),
        supabase.from("public_vendors").select("*").in("id", vendorIds),
      ]);
    if (locationError || vendorsError) {
      console.error("Public listing metadata query failed", {
        locationErrorCode: locationError?.code,
        vendorErrorCode: vendorsError?.code,
      });
      return {
        configured: true,
        error: MARKETPLACE_UNAVAILABLE_MESSAGE,
        items: [] as Listing[],
        total: 0,
        page,
        totalPages: 1,
        destinations: (destinationsRes.data ?? []) as Destination[],
        locationRequired: false,
      };
    }

    const locationMap = new Map(
      (locationRows ?? []).map((location) => [location.id, location])
    );
    const safetyEntries = await Promise.all(
      listingRowsTyped.map(async (listing) => {
      const location = locationMap.get(listing.id);
      const latitude = typeof location?.latitude === "number" ? location.latitude : null;
      const longitude = typeof location?.longitude === "number" ? location.longitude : null;
      const safety = await getLiveListingSafetyStatus({
            id: listing.id,
            destination_id: listing.destination_id,
            category: listing.category,
            latitude,
            longitude,
          location_verified: location?.location_verified === true,
      });
      return [listing.id, safety] as const;
      })
    );
    const safetyMap = new Map(safetyEntries);
    const vendorMap = new Map(
      ((vendors ?? []) as PublicVendor[]).map((vendor) => [vendor.id, vendor])
    );
    const distanceMap = new Map(
      orderedMatches.map((match) => [match.listing_id, match.distance_m])
    );
    const itemMap = new Map(
      listingRowsTyped.map((listing) => [
        listing.id,
        {
          ...listing,
          vendor: vendorMap.get(listing.vendor_id),
          safety: safetyMap.get(listing.id) ?? null,
          distance_m: distanceMap.get(listing.id) ?? null,
        },
      ])
    );
    const orderedItems: Listing[] = [];
    for (const id of ids) {
      const listing = itemMap.get(id);
      if (listing) orderedItems.push(listing);
    }
    if ((params.sort ?? "recommended") === "recommended") {
      const safetyRank = (status: string | undefined) =>
        status === "GO" ? 4 : status === "CAUTION" ? 3 : status === "UNAVAILABLE" ? 2 : 1;
      orderedItems.sort(
        (first, second) =>
          safetyRank(second.safety?.status) - safetyRank(first.safety?.status) ||
          Number(second.rating_avg) - Number(first.rating_avg) ||
          Number(first.distance_m ?? Number.MAX_SAFE_INTEGER) -
            Number(second.distance_m ?? Number.MAX_SAFE_INTEGER)
      );
    }
    items = orderedItems;
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    configured: true,
    error: null,
    items,
    total,
    page,
    totalPages,
    destinations: (destinationsRes.data ?? []) as Destination[],
    locationRequired: false,
  };
}

/**
 * Parses natural-language coastal trip prompts. Uses Gemini only if GEMINI_API_KEY
 * is set; otherwise extracts structured tokens deterministically.
 */
async function extractTripIntent(
  intentText: string
): Promise<{
  keywords: string[];
  detectedCategory?: ListingCategory;
  detectedGuests?: number;
  detectedMaxBudget?: number;
  aiEnhanced: boolean;
}> {
  const clean = intentText.trim();
  const lower = clean.toLowerCase();
  const fallbackCategory: ListingCategory | undefined =
    lower.includes("jet ski") || lower.includes("jetski")
      ? "jet_ski"
      : lower.includes("boat") || lower.includes("charter") || lower.includes("yacht")
        ? "boat"
        : lower.includes("hut") || lower.includes("cabana") || lower.includes("beach")
          ? "beach_hut"
          : lower.includes("gear") || lower.includes("kayak") || lower.includes("paddleboard") || lower.includes("equipment")
            ? "coastal_gear"
            : undefined;

  const guestMatch = lower.match(/(\d+)\s*(?:people|guests|persons|adults|kids|friends)/);
  const budgetMatch = lower.match(/(?:under|below|max|\$)\s*(\d{2,5})/);

  const deterministic = {
    keywords: clean
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 2),
    detectedCategory: fallbackCategory,
    detectedGuests: guestMatch?.[1] ? Number(guestMatch[1]) : undefined,
    detectedMaxBudget: budgetMatch?.[1] ? Number(budgetMatch[1]) : undefined,
    aiEnhanced: false,
  };

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey || !clean) {
    return deterministic;
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        geminiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Extract coastal trip search parameters as JSON with keys: keywords (string[]), category ("beach_hut"|"boat"|"jet_ski"|"coastal_gear"|null), guests (number|null), maxBudget (number|null). Query: "${clean}"`,
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );

    if (!res.ok) return deterministic;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return deterministic;

    const parsed = JSON.parse(rawText) as {
      keywords?: string[];
      category?: ListingCategory | null;
      guests?: number | null;
      maxBudget?: number | null;
    };

    return {
      keywords:
        Array.isArray(parsed.keywords) && parsed.keywords.length > 0
          ? parsed.keywords.map((k) => k.toLowerCase())
          : deterministic.keywords,
      detectedCategory: parsed.category ?? deterministic.detectedCategory,
      detectedGuests: parsed.guests ?? deterministic.detectedGuests,
      detectedMaxBudget: parsed.maxBudget ?? deterministic.detectedMaxBudget,
      aiEnhanced: true,
    };
  } catch {
    return deterministic;
  }
}

export async function smartMatchListings(input: SmartMatchInput): Promise<{
  configured: boolean;
  aiEnhanced: boolean;
  matches: MatchedListing[];
  error?: string;
}> {
  const { configured, items, error } = await searchListings({
    destinationId: input.destinationId,
    category: input.category,
    localArea: input.localArea,
    pageSize: 9,
  });

  if (!configured) {
    return { configured: false, aiEnhanced: false, matches: [] };
  }
  if (error) {
    return { configured: true, aiEnhanced: false, matches: [], error };
  }

  const intent = input.intentText
    ? await extractTripIntent(input.intentText)
    : {
        keywords: [],
        detectedCategory: undefined,
        detectedGuests: undefined,
        detectedMaxBudget: undefined,
        aiEnhanced: false,
      };

  const targetCategory =
    input.category && input.category !== "all" ? input.category : intent.detectedCategory;
  const targetGuests = input.guests ?? intent.detectedGuests;
  const targetBudget = input.maxBudget ?? intent.detectedMaxBudget;
  const userExp = input.experienceLevel ?? "beginner";

  const scored: MatchedListing[] = items.map((item) => {
    let score = 50;
    const reasons: string[] = [];
    const safetyGrade = item.safety?.status ?? "UNAVAILABLE";
    const blocked = safetyGrade === "NO-GO";

    if (safetyGrade === "GO") {
      score += 30;
      reasons.push("Sea Gate is GO for safe departure");
    } else if (safetyGrade === "CAUTION") {
      score += 10;
      reasons.push("Sea Gate is CAUTION (safety acknowledgment required)");
    } else if (safetyGrade === "UNAVAILABLE") {
      reasons.push("Live marine telemetry unavailable — verify before booking");
    } else {
      score -= 40;
      reasons.push("Blocked by active NO-GO sea conditions");
    }

    if (targetCategory && item.category === targetCategory) {
      score += 15;
      reasons.push("Matches preferred watercraft / hut type");
    }

    if (targetGuests) {
      if (item.capacity >= targetGuests) {
        score += 12;
        reasons.push(`Fits your party of ${targetGuests}`);
      } else {
        score -= 25;
      }
    }

    if (targetBudget && input.currency) {
      if (item.currency.toUpperCase() === input.currency.toUpperCase() && Number(item.price_amount) <= targetBudget) {
        score += 10;
        reasons.push(`Within ${input.currency.toUpperCase()} ${targetBudget} budget`);
      } else {
        score -= 15;
      }
    }

    if (EXP_RANK[userExp] >= EXP_RANK[item.min_experience_level]) {
      score += 8;
      reasons.push(`Suitable for ${userExp} skill level`);
    } else {
      score -= 20;
    }

    if (intent.keywords.length > 0) {
      const haystack = `${item.title} ${item.summary} ${item.description} ${
        item.destination?.name ?? ""
      } ${item.amenities.join(" ")}`.toLowerCase();
      const hits = intent.keywords.filter((kw) => haystack.includes(kw));
      if (hits.length > 0) {
        score += Math.min(18, hits.length * 6);
        reasons.push(`Matches "${hits.slice(0, 2).join(", ")}"`);
      }
    }

    return {
      ...item,
      matchScore: Math.max(0, Math.min(100, score)),
      matchReasons: reasons,
      bookingBlockedBySafety: blocked,
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);
  return { configured: true, aiEnhanced: intent.aiEnhanced, matches: scored };
}
