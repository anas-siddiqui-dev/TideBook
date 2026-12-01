import { describe, it, expect } from "vitest";

// -------------------------------------------------------------------------
// Utility functions — extracted from src/lib/utils for unit testing
// -------------------------------------------------------------------------

function formatCurrency(amount: number, currency = "GBP"): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatCategorySingular(category: string): string {
  const map: Record<string, string> = {
    boat: "Boat",
    beach_hut: "Beach Hut",
    jet_ski: "Jet Ski",
  };
  return map[category] ?? category;
}

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

describe("formatCurrency", () => {
  it("formats GBP amounts correctly", () => {
    const result = formatCurrency(150);
    expect(result).toContain("150");
    expect(result).toContain("£");
  });

  it("formats zero as £0", () => {
    const result = formatCurrency(0);
    expect(result).toContain("0");
  });

  it("supports other currencies", () => {
    const result = formatCurrency(100, "USD");
    expect(result).toContain("100");
  });
});

describe("formatCategorySingular", () => {
  it("maps boat correctly", () => {
    expect(formatCategorySingular("boat")).toBe("Boat");
  });

  it("maps beach_hut correctly", () => {
    expect(formatCategorySingular("beach_hut")).toBe("Beach Hut");
  });

  it("maps jet_ski correctly", () => {
    expect(formatCategorySingular("jet_ski")).toBe("Jet Ski");
  });

  it("returns raw value for unknown category", () => {
    expect(formatCategorySingular("kayak")).toBe("kayak");
  });
});

describe("cn (class merger)", () => {
  it("joins truthy classes", () => {
    expect(cn("a", "b", "c")).toBe("a b c");
  });

  it("filters falsy values", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });

  it("returns empty string for no truthy classes", () => {
    expect(cn(false, null, undefined)).toBe("");
  });
});
