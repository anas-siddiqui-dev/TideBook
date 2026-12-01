import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Destination,
  ExperienceLevel,
  Listing,
  ListingCategory,
  SafetyStatus,
} from "@/types/database";

export interface SearchListingsParams {
  query?: string;
  destinationId?: string;
  category?: ListingCategory | "all";
  safety?: "GO" | "CAUTION" | "ALL";
  guests?: number;
  maxPrice?: number;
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
  experienceLevel?: ExperienceLevel;
}

export interface MatchedListing extends Listing {
  matchScore: number;
  matchReasons: string[];
  bookingBlockedBySafety: boolean;
}

const EXP_RANK: Record<ExperienceLevel, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
};

export async function searchListings(params: SearchListingsParams) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      configured: false,
      items: [] as Listing[],
      total: 0,
      page: 1,
      totalPages: 1,
      destinations: [] as Destination[],
    };
  }

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(24, Math.max(1, params.pageSize ?? 9));

  const [{ data: destData }, { data: safetyData }, listingsRes] = await Promise.all([
    supabase.from("destinations").select("*").eq("is_active", true).order("name"),
    supabase.from("current_safety_statuses").select("*"),
    supabase
      .from("listings")
      .select(
        "*, destination:destinations(*), vendor:vendors(*), images:listing_images(*)"
      )
      .eq("approval_status", "approved")
      .eq("is_available", true),
  ]);

  const safetyMap = new Map<string, SafetyStatus>();
  for (const s of (safetyData ?? []) as SafetyStatus[]) {
    safetyMap.set(`${s.destination_id}:${s.category}`, s);
  }

  let items = ((listingsRes.data ?? []) as Listing[])
    .filter((l) => l.vendor?.status === "approved")
    .map((l) => ({
      ...l,
      safety: safetyMap.get(`${l.destination_id}:${l.category}`) ?? null,
    }));

  if (params.query?.trim()) {
    const q = params.query.trim().toLowerCase();
    items = items.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.destination?.name.toLowerCase().includes(q) ||
        l.destination?.region.toLowerCase().includes(q) ||
        l.amenities.some((a) => a.toLowerCase().includes(q))
    );
  }

  if (params.destinationId && params.destinationId !== "all") {
    items = items.filter((l) => l.destination_id === params.destinationId);
  }

  if (params.category && params.category !== "all") {
    items = items.filter((l) => l.category === params.category);
  }

  if (params.guests && params.guests > 0) {
    items = items.filter((l) => l.capacity >= params.guests!);
  }

  if (params.maxPrice && params.maxPrice > 0) {
    items = items.filter((l) => Number(l.price_amount) <= params.maxPrice!);
  }

  if (params.safety === "GO") {
    items = items.filter((l) => l.safety?.status === "GO");
  } else if (params.safety === "CAUTION") {
    items = items.filter(
      (l) => l.safety?.status === "GO" || l.safety?.status === "CAUTION"
    );
  }

  switch (params.sort) {
    case "price_asc":
      items.sort((a, b) => Number(a.price_amount) - Number(b.price_amount));
      break;
    case "price_desc":
      items.sort((a, b) => Number(b.price_amount) - Number(a.price_amount));
      break;
    case "rating":
      items.sort((a, b) => Number(b.rating_avg) - Number(a.rating_avg));
      break;
    default: {
      const rankSafety = (s?: SafetyStatus | null) => {
        if (!s) return 1;
        if (s.status === "GO") return 4;
        if (s.status === "CAUTION") return 3;
        if (s.status === "UNAVAILABLE") return 2;
        return 0;
      };
      items.sort((a, b) => {
        const safetyDiff = rankSafety(b.safety) - rankSafety(a.safety);
        if (safetyDiff !== 0) return safetyDiff;
        return Number(b.rating_avg) - Number(a.rating_avg);
      });
    }
  }

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const paged = items.slice((page - 1) * pageSize, page * pageSize);

  return {
    configured: true,
    items: paged,
    total,
    page,
    totalPages,
    destinations: (destData ?? []) as Destination[],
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
}> {
  const { configured, items } = await searchListings({
    destinationId: input.destinationId,
    category: input.category,
    pageSize: 50,
  });

  if (!configured) {
    return { configured: false, aiEnhanced: false, matches: [] };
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

    if (targetBudget) {
      if (Number(item.price_amount) <= targetBudget) {
        score += 10;
        reasons.push(`Within \$${targetBudget} budget`);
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
