import { createHmac, timingSafeEqual } from "node:crypto";

export const CUSTOMER_LOCATION_COOKIE = "tidebook_local_area";
export const LOCAL_SEARCH_RADIUS_METERS = 50_000;
const LOCATION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24;
const MAX_GPS_TO_NETWORK_DISTANCE_METERS = LOCAL_SEARCH_RADIUS_METERS;

export interface LocalSearchArea {
  latitude: number;
  longitude: number;
  source: "browser" | "network";
}

interface SignedLocation {
  latitude: number;
  longitude: number;
  issuedAt: number;
}

function locationSecret() {
  return process.env.CUSTOMER_LOCATION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    null;
}

export function normalizeCoordinates(latitude: unknown, longitude: unknown) {
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return {
    latitude: Number(latitude.toFixed(3)),
    longitude: Number(longitude.toFixed(3)),
  };
}

function signPayload(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSignedLocationToken(
  latitude: number,
  longitude: number,
  nowMs = Date.now()
) {
  const secret = locationSecret();
  const coordinates = normalizeCoordinates(latitude, longitude);
  if (!secret || !coordinates) return null;

  const payload = Buffer.from(
    JSON.stringify({ ...coordinates, issuedAt: nowMs } satisfies SignedLocation)
  ).toString("base64url");
  return `${payload}.${signPayload(payload, secret)}`;
}

export function verifySignedLocationToken(token: string, nowMs = Date.now()) {
  const secret = locationSecret();
  if (!secret) return null;

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;

  const expected = Buffer.from(signPayload(payload, secret));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as Partial<SignedLocation>;
    const coordinates = normalizeCoordinates(value.latitude, value.longitude);
    if (
      !coordinates ||
      typeof value.issuedAt !== "number" ||
      !Number.isFinite(value.issuedAt) ||
      value.issuedAt > nowMs + 60_000 ||
      nowMs - value.issuedAt > LOCATION_COOKIE_MAX_AGE_SECONDS * 1000
    ) {
      return null;
    }
    return { ...coordinates, issuedAt: value.issuedAt };
  } catch {
    return null;
  }
}

export function getTrustedNetworkLocation(headers: Headers): LocalSearchArea | null {
  const provider =
    process.env.CUSTOMER_GEOLOCATION_PROVIDER?.trim().toLowerCase() ||
    (process.env.VERCEL === "1" ? "vercel" : process.env.CF_PAGES ? "cloudflare" : "");

  const latitudeHeader =
    provider === "vercel"
      ? "x-vercel-ip-latitude"
      : provider === "cloudflare"
        ? "cf-iplatitude"
        : null;
  const longitudeHeader =
    provider === "vercel"
      ? "x-vercel-ip-longitude"
      : provider === "cloudflare"
        ? "cf-iplongitude"
        : null;
  if (!latitudeHeader || !longitudeHeader) return null;

  const rawLatitude = headers.get(latitudeHeader);
  const rawLongitude = headers.get(longitudeHeader);
  if (!rawLatitude?.trim() || !rawLongitude?.trim()) return null;
  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);
  const coordinates = normalizeCoordinates(latitude, longitude);
  return coordinates ? { ...coordinates, source: "network" } : null;
}

function readLocationCookie(headers: Headers) {
  const cookieHeader = headers.get("cookie");
  if (!cookieHeader) return null;

  const encoded = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${CUSTOMER_LOCATION_COOKIE}=`))
    ?.slice(CUSTOMER_LOCATION_COOKIE.length + 1);
  if (!encoded) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(encoded);
  } catch {
    return null;
  }
  const signed = verifySignedLocationToken(decoded);
  return signed
    ? { latitude: signed.latitude, longitude: signed.longitude, source: "browser" as const }
    : null;
}

export function getCustomerSearchArea(headers: Headers): LocalSearchArea | null {
  const networkLocation = getTrustedNetworkLocation(headers);
  const browserLocation = readLocationCookie(headers);
  if (!browserLocation) return networkLocation;
  if (!networkLocation) return browserLocation;

  return (
    distanceBetweenCoordinates(browserLocation, networkLocation) <=
    MAX_GPS_TO_NETWORK_DISTANCE_METERS
      ? browserLocation
      : networkLocation
  );
}

export function distanceBetweenCoordinates(
  first: Pick<LocalSearchArea, "latitude" | "longitude">,
  second: Pick<LocalSearchArea, "latitude" | "longitude">
) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(second.latitude - first.latitude);
  const longitudeDelta = radians(second.longitude - first.longitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(first.latitude)) *
      Math.cos(radians(second.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function customerLocationCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: LOCATION_COOKIE_MAX_AGE_SECONDS,
  };
}

export function isBrowserLocationWithinNetworkArea(
  browser: LocalSearchArea,
  network: LocalSearchArea
) {
  return distanceBetweenCoordinates(browser, network) <= MAX_GPS_TO_NETWORK_DISTANCE_METERS;
}
