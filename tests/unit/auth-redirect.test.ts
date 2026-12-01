import { describe, expect, it } from "vitest";
import { getSafeInternalRedirectPath } from "@/lib/auth/redirect";

describe("getSafeInternalRedirectPath", () => {
  it("preserves safe internal paths with query and hash", () => {
    expect(getSafeInternalRedirectPath("/bookings?tab=upcoming#list")).toBe(
      "/bookings?tab=upcoming#list"
    );
  });

  it.each([
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "account",
  ])("falls back for unsafe redirect %s", (redirect) => {
    expect(getSafeInternalRedirectPath(redirect)).toBe("/account");
  });
});
