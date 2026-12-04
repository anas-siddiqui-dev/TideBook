import { NextResponse } from "next/server";
import {
  createSignedLocationToken,
  customerLocationCookieOptions,
  getCustomerSearchArea,
  getTrustedNetworkLocation,
  isBrowserLocationWithinNetworkArea,
  normalizeCoordinates,
  CUSTOMER_LOCATION_COOKIE,
} from "@/lib/services/customer-location.service";

export async function GET(request: Request) {
  const area = getCustomerSearchArea(request.headers);
  return NextResponse.json({
    available: Boolean(area),
    source: area?.source ?? null,
  });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-origin location updates are not allowed." }, { status: 403 });
  }

  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Valid browser location coordinates are required." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const coordinates = normalizeCoordinates(input.latitude, input.longitude);
  if (!coordinates) {
    return NextResponse.json({ error: "Valid browser location coordinates are required." }, { status: 400 });
  }

  const browserArea = { ...coordinates, source: "browser" as const };
  const networkArea = getTrustedNetworkLocation(request.headers);
  if (process.env.NODE_ENV === "production" && !networkArea) {
    return NextResponse.json(
      { error: "A trusted network location provider must be configured before saving browser location." },
      { status: 503 }
    );
  }
  if (
    networkArea &&
    !isBrowserLocationWithinNetworkArea(browserArea, networkArea)
  ) {
    return NextResponse.json(
      {
        error:
          "Your device location is too far from the network's approximate area. The approximate area will be used instead.",
      },
      { status: 409 }
    );
  }

  const token = createSignedLocationToken(coordinates.latitude, coordinates.longitude);
  if (!token) {
    return NextResponse.json(
      { error: "Location saving is unavailable because server signing is not configured." },
      { status: 503 }
    );
  }

  const response = NextResponse.json({ available: true, source: "browser" });
  response.cookies.set(
    CUSTOMER_LOCATION_COOKIE,
    token,
    customerLocationCookieOptions(process.env.NODE_ENV === "production")
  );
  return response;
}
