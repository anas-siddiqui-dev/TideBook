const INTERNAL_REDIRECT_ORIGIN = "https://tidebook.local";

export function getSafeInternalRedirectPath(
  value: string | null,
  fallback = "/account"
): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }

  try {
    const url = new URL(value, INTERNAL_REDIRECT_ORIGIN);
    if (url.origin !== INTERNAL_REDIRECT_ORIGIN) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
