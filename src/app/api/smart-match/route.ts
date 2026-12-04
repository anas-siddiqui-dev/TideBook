import { NextResponse } from "next/server";
import { z } from "zod";
import { smartMatchListings } from "@/lib/services/matching.service";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getCustomerSearchArea } from "@/lib/services/customer-location.service";

const smartMatchSchema = z.object({
  intentText: z.string().trim().max(300).optional(),
  category: z.enum(["all", "beach_hut", "boat", "jet_ski", "coastal_gear"]).optional(),
  guests: z.coerce.number().int().min(1).max(100).optional(),
  maxBudget: z.coerce.number().min(0).max(100_000_000).optional(),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()).optional(),
  experienceLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
}).refine((value) => value.maxBudget === undefined || Boolean(value.currency), {
  message: "A currency is required with a budget.",
});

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

    const localArea = getCustomerSearchArea(request.headers);
    if (!localArea) {
      return NextResponse.json(
        { error: "Set your current local area before matching nearby listings." },
        { status: 428 }
      );
    }

    const result = await smartMatchListings({ ...parsed.data, localArea });
    return NextResponse.json(result, { status: result.error ? 503 : 200 });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
