import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  rpcMock,
  fromMock,
  dispatchNotificationMock,
  getLiveListingSafetyStatusMock,
} = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  fromMock: vi.fn(),
  dispatchNotificationMock: vi.fn(),
  getLiveListingSafetyStatusMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({})),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    rpc: rpcMock,
    from: fromMock,
  })),
}));

vi.mock("@/lib/services/notification.service", () => ({
  dispatchNotification: dispatchNotificationMock,
}));

vi.mock("@/lib/services/safety.service", () => ({
  getLiveListingSafetyStatus: getLiveListingSafetyStatusMock,
}));

import { createGuidedBooking } from "@/lib/services/booking.service";

const SAMPLE_LISTING = {
  id: "11111111-1111-4111-8111-111111111111",
  vendor_id: "22222222-2222-4222-8222-222222222222",
  destination_id: "33333333-3333-4333-8333-333333333305",
  title: "Hawke's Bay Sunset Hut",
  category: "beach_hut",
  price_amount: 45000,
  currency: "PKR",
  capacity: 18,
  approval_status: "approved",
  is_available: true,
  time_zone: "Asia/Karachi",
  latitude: 24.85,
  longitude: 66.85,
  location_verified: true,
  vendor: {
    id: "22222222-2222-4222-8222-222222222222",
    owner_id: "44444444-4444-4444-8444-444444444444",
    business_name: "Karachi Coastal Huts",
    contact_email: "ops@example.com",
    status: "approved",
  },
  destination: {
    id: "33333333-3333-4333-8333-333333333305",
    time_zone: "Asia/Karachi",
  },
};

function makeTableChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const methods = ["select", "eq", "gte", "lte", "order", "limit", "insert", "update"];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(async () => result);
  chain.single = vi.fn(async () => result);
  chain.then = (resolve: (val: unknown) => void) => Promise.resolve(result).then(resolve);
  return chain;
}

describe("createGuidedBooking (mocked Supabase)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dispatchNotificationMock.mockResolvedValue({ ok: true, emailStatus: "not_sent" });
  });

  it("rejects booking when customer local area is not set", async () => {
    const res = await createGuidedBooking(
      "cust-1",
      "cust@example.com",
      "Ali",
      {
        listing_id: SAMPLE_LISTING.id,
        request_type: "booking",
        trip_date: "2099-06-06",
        guest_count: 6,
        safety_acknowledged: true,
      },
      null
    );
    expect(res.ok).toBe(false);
    expect(res.status).toBe(428);
  });

  it("rejects booking when listing is outside customer local area", async () => {
    rpcMock.mockResolvedValue({ data: [], error: null });
    const res = await createGuidedBooking(
      "cust-1",
      "cust@example.com",
      "Ali",
      {
        listing_id: SAMPLE_LISTING.id,
        request_type: "booking",
        trip_date: "2099-06-06",
        guest_count: 6,
        safety_acknowledged: true,
      },
      { latitude: 4.175, longitude: 73.509, source: "browser" }
    );
    expect(res.ok).toBe(false);
    expect(res.status).toBe(404);
    expect(res.error).toMatch(/local marketplace area/i);
  });

  it("blocks booking when live sea-condition status is NO-GO", async () => {
    rpcMock.mockResolvedValue({ data: [{ listing_id: SAMPLE_LISTING.id }], error: null });
    getLiveListingSafetyStatusMock.mockResolvedValue({ status: "NO-GO" });
    fromMock.mockImplementation((table: string) => {
      if (table === "listings") return makeTableChain({ data: SAMPLE_LISTING, error: null });
      if (table === "listing_availability") return makeTableChain({ data: null, error: null });
      if (table === "platform_settings") return makeTableChain({ data: { value: true }, error: null });
      return makeTableChain({ data: null, error: null });
    });

    const res = await createGuidedBooking(
      "cust-1",
      "cust@example.com",
      "Ali",
      {
        listing_id: SAMPLE_LISTING.id,
        request_type: "booking",
        trip_date: "2099-06-06",
        guest_count: 6,
        safety_acknowledged: true,
      },
      { latitude: 24.861, longitude: 66.975, source: "browser" }
    );
    expect(res.ok).toBe(false);
    expect(res.status).toBe(422);
    expect(res.error).toMatch(/NO-GO/i);
  });

  it("maps database overlap trigger error (23P01) to 409 Conflict", async () => {
    rpcMock.mockResolvedValue({ data: [{ listing_id: SAMPLE_LISTING.id }], error: null });
    getLiveListingSafetyStatusMock.mockResolvedValue({ status: "GO" });
    fromMock.mockImplementation((table: string) => {
      if (table === "listings") return makeTableChain({ data: SAMPLE_LISTING, error: null });
      if (table === "listing_availability") return makeTableChain({ data: null, error: null });
      if (table === "platform_settings") return makeTableChain({ data: { value: true }, error: null });
      if (table === "bookings") {
        return makeTableChain({ data: null, error: { code: "23P01", message: "Overlap" } });
      }
      return makeTableChain({ data: null, error: null });
    });

    const res = await createGuidedBooking(
      "cust-1",
      "cust@example.com",
      "Ali",
      {
        listing_id: SAMPLE_LISTING.id,
        request_type: "booking",
        trip_date: "2099-06-06",
        end_date: "2099-06-07",
        guest_count: 6,
        safety_acknowledged: true,
      },
      { latitude: 24.861, longitude: 66.975, source: "browser" }
    );
    expect(res.ok).toBe(false);
    expect(res.status).toBe(409);
  });

  it("creates pending_approval booking and notifies vendor & customer", async () => {
    rpcMock.mockResolvedValue({ data: [{ listing_id: SAMPLE_LISTING.id }], error: null });
    getLiveListingSafetyStatusMock.mockResolvedValue({ status: "GO" });
    const createdBooking = {
      id: "55555555-5555-4555-8555-555555555555",
      reference_code: "TB-999999",
      status: "pending_approval",
    };
    fromMock.mockImplementation((table: string) => {
      if (table === "listings") return makeTableChain({ data: SAMPLE_LISTING, error: null });
      if (table === "listing_availability") return makeTableChain({ data: null, error: null });
      if (table === "platform_settings") return makeTableChain({ data: { value: true }, error: null });
      if (table === "bookings") return makeTableChain({ data: createdBooking, error: null });
      return makeTableChain({ data: null, error: null });
    });

    const res = await createGuidedBooking(
      "cust-1",
      "cust@example.com",
      "Ali",
      {
        listing_id: SAMPLE_LISTING.id,
        request_type: "booking",
        trip_date: "2099-06-06",
        end_date: "2099-06-07",
        guest_count: 8,
        safety_acknowledged: true,
        customer_notes: "Contact: +92 300 0000000\nBudget (PKR): 45000\nRequirements: Generator needed",
      },
      { latitude: 24.861, longitude: 66.975, source: "browser" }
    );
    expect(res.ok).toBe(true);
    expect(res.status).toBe(201);
    expect(dispatchNotificationMock).toHaveBeenCalledTimes(2);
  });
});
