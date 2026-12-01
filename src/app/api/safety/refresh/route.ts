import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { syncAllDestinationsSafety } from "@/lib/services/safety.service";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const requestHost = (
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ??
    request.headers.get("host")
  )?.toLowerCase();

  if (origin && requestHost) {
    try {
      if (new URL(origin).host.toLowerCase() !== requestHost) {
        return NextResponse.json({ error: "Cross-origin refresh is not allowed." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
    }
  }

  const clientLimit = checkRateLimit(`safety-refresh:${getClientIp(request)}`, 1, 5 * 60_000);
  if (!clientLimit.allowed) {
    return NextResponse.json(
      { error: "Sea conditions were refreshed recently. Please wait five minutes before retrying." },
      { status: 429 }
    );
  }

  const globalLimit = checkRateLimit("safety-refresh:global", 3, 60_000);
  if (!globalLimit.allowed) {
    return NextResponse.json(
      { error: "The live sea-data refresh service is busy. Please try again shortly." },
      { status: 429 }
    );
  }

  const result = await syncAllDestinationsSafety();
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
