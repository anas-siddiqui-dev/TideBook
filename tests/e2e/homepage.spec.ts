import { test, expect } from "@playwright/test";

test.describe("Homepage", () => {
  test("loads and displays the hero section", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/TideBook/i);
    // Hero heading should be visible
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
  });

  test("mobile bottom nav is visible on small screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const nav = page.locator("nav[aria-label='Mobile bottom navigation']");
    await expect(nav).toBeVisible();
  });
});

test.describe("Explore page", () => {
  test("loads and shows listings or empty state", async ({ page }) => {
    await page.goto("/explore");
    await expect(page).toHaveURL(/\/explore/);
    // Page should not crash — either listings grid or empty state
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(10);
  });
});

test.describe("Local marketplace restrictions", () => {
  test("public discovery routes render without unhandled browser exceptions", async ({ page }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.name));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    for (const path of ["/explore", "/safety", "/karachi-beach-huts"]) {
      await page.goto(path);
      await expect(page.locator("body")).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("explains safe fallback behavior when browser geolocation is denied", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
          getCurrentPosition(
            _success: PositionCallback,
            error: PositionErrorCallback
          ) {
            error({ code: 1, message: "Permission denied" } as GeolocationPositionError);
          },
        },
      });
    });

    await page.goto("/explore");
    await page.getByRole("button", { name: "Use my location" }).click();
    await expect(
      page.getByText(/Location permission was denied or unavailable/i)
    ).toBeVisible();
    await expect(page.getByText(/otherwise no listings are shown/i)).toBeVisible();
  });

  test("does not return listings when location is missing, even with caller-supplied coordinates", async ({
    request,
  }) => {
    const response = await request.get(
      "/api/search?latitude=24.8607&longitude=66.975&country_code=PK&destination=Karachi"
    );

    expect(response.status()).toBe(428);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringMatching(/current local area/i),
    });
  });
});

test.describe("Safety page", () => {
  test("renders without crashing", async ({ page }) => {
    await page.goto("/safety");
    await expect(page).toHaveURL(/\/safety/);
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.toLowerCase()).toMatch(/sea|safety|condition|tide/i);
    await expect(page.getByRole("button", { name: /refresh sea conditions/i })).toBeVisible();
  });
});

test.describe("Auth pages", () => {
  test("login page renders a form", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: /customer \/ explorer/i })).toBeVisible();
    await page.getByRole("button", { name: /customer \/ explorer/i }).click();
    await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  });

  test("auth callback failure returns to login instead of an external next URL", async ({ page }) => {
    await page.goto("/auth/callback?next=%2F%2Fexample.com");
    await expect(page).toHaveURL(/\/login\?error=auth_callback_failed$/);
  });

  test("register page renders a form", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("button", { name: /customer \/ explorer/i })).toBeVisible();
    await page.getByRole("button", { name: /customer \/ explorer/i }).click();
    await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible();
  });

  test("forgot password page renders email field", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page.getByRole("textbox", { name: /email/i })).toBeVisible();
  });
});

test.describe("Legal pages", () => {
  test("terms page loads", async ({ page }) => {
    await page.goto("/legal/terms");
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible();
  });

  test("privacy page loads", async ({ page }) => {
    await page.goto("/legal/privacy");
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible();
  });
});

test.describe("Install / PWA page", () => {
  test("install page renders instructions", async ({ page }) => {
    await page.goto("/install");
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.toLowerCase()).toMatch(/install|app|android/i);
  });
});

test.describe("Protected redirects", () => {
  async function expectProtectedPageOrSetup(page: import("@playwright/test").Page, path: string) {
    await page.goto(path);
    const health = await page.request.get("/api/health").then((r) => r.json());
    if (!health.integrations.supabaseConfigured) {
      await expect(page.getByRole("region", { name: "Database configuration notice" })).toBeVisible();
    } else {
      await expect(page).toHaveURL(/\/login/);
    }
  }

  test("account page redirects to login when unauthenticated", async ({ page }) => {
    await expectProtectedPageOrSetup(page, "/account");
  });

  test("bookings page redirects to login when unauthenticated", async ({ page }) => {
    await expectProtectedPageOrSetup(page, "/bookings");
  });

  test("saved page redirects to login when unauthenticated", async ({ page }) => {
    await expectProtectedPageOrSetup(page, "/saved");
  });

  test("vendor dashboard redirects to login when unauthenticated", async ({ page }) => {
    await expectProtectedPageOrSetup(page, "/vendor");
  });

  test("provider workspace redirects to login when unauthenticated", async ({ page }) => {
    await expectProtectedPageOrSetup(page, "/provider");
  });

  test("provider availability API rejects unauthenticated updates", async ({ request }) => {
    const response = await request.patch(
      "/api/provider/listings/00000000-0000-4000-8000-000000000000/availability",
      { data: { is_available: false } }
    );
    expect(response.status()).toBe(401);
  });

  test("vendor availability API rejects unauthenticated date edits", async ({ request }) => {
    const response = await request.post(
      "/api/vendor/listings/00000000-0000-4000-8000-000000000000/availability",
      {
        data: {
          blocked_date: "2099-06-06",
          reason: "Open for bookings",
          availability_status: "available",
        },
      }
    );
    expect(response.status()).toBe(401);
  });

  test("booking API rejects unauthenticated booking creation", async ({ request }) => {
    const response = await request.post("/api/bookings", {
      data: {
        listing_id: "00000000-0000-4000-8000-000000000000",
        request_type: "booking",
        trip_date: "2099-06-06",
        guest_count: 2,
        safety_acknowledged: true,
      },
    });
    expect(response.status()).toBe(401);
  });

  test("admin console redirects to login when unauthenticated", async ({ page }) => {
    await expectProtectedPageOrSetup(page, "/admin");
  });
});
