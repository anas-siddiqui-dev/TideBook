import { NextResponse } from "next/server";
import { z } from "zod";
import { smartMatchListings } from "@/lib/services/matching.service";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const smartMatchSchema = z.object({
  intentText: z.string().trim().max(300).optional(),
  destinationId: z.string().optional(),
  category: z.enum(["all", "beach_hut", "boat", "jet_ski", "coastal_gear"]).optional(),
  guests: z.coerce.number().int().min(1).max(100).optional(),
  maxBudget: z.coerce.number().min(10).max(50000).optional(),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()).optional(),
  experienceLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  radiusKm: z.number().finite().min(1).max(500).optional(),
}).refine(
  (value) =>
    (value.latitude === undefined) === (value.longitude === undefined) &&
    (value.radiusKm === undefined ||
      (value.latitude !== undefined && value.longitude !== undefined)),
  { message: "Map search requires valid coordinates and a radius", path: ["latitude"] }
);

export async function POST(request: Request) {
  const rl = checkRateLimit(`smart-match:${getClientIp(request)}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded. Try again shortly." }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = smartMatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid match criteria" },
        { status: 400 }
      );
    }

    const result = await smartMatchListings(parsed.data);
    return NextResponse.json(result, { status: result.error ? 503 : 200 });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
