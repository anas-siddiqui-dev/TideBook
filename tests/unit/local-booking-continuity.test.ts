import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseAdminClient: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  dispatchNotification: vi.fn(),
  getLiveListingSafetyStatus: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
  bookingInsert: vi.fn(),
  bookingSingle: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: mocks.createSupabaseAdminClient,
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));
vi.mock("@/lib/services/notification.service", () => ({
  dispatchNotification: mocks.dispatchNotification,
}));
vi.mock("@/lib/services/safety.service", () => ({
  getLiveListingSafetyStatus: mocks.getLiveListingSafetyStatus,
}));

import { createGuidedBooking } from "@/lib/services/booking.service";

function query(result: unknown) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    gte: vi.fn(() => builder),
    lte: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    order: vi.fn(async () => result),
    maybeSingle: vi.fn(async () => result),
  };
  return builder;
}

const localArea = { latitude: 24.861, longitude: 66.975, source: "browser" as const };
const bookingInput = {
  listing_id: "listing-local",
  request_type: "booking" as const,
  trip_date: "2099-06-06",
  end_date: "2099-06-07",
  guest_count: 4,
  safety_acknowledged: true,
};

beforeEach(() => {
  vi.useRealTimers();
  mocks.createSupabaseServerClient.mockReset().mockResolvedValue({});
  mocks.rpc.mockReset().mockResolvedValue({
    data: [{ listing_id: "listing-local" }],
    error: null,
  });
  mocks.dispatchNotification.mockReset().mockResolvedValue({
    ok: true,
    emailStatus: "unconfigured",
  });
  mocks.getLiveListingSafetyStatus.mockReset().mockResolvedValue({ status: "GO" });
  mocks.insert.mockReset();
  mocks.bookingSingle.mockReset().mockResolvedValue({
    data: { id: "booking-created", reference_code: "TB-TEST" },
    error: null,
  });

  const listing = {
    id: "listing-local",
    vendor_id: "vendor-local",
    destination_id: "destination-local",
    title: "Nearby cabana",
    price_amount: 30000,
    currency: "PKR",
    capacity: 20,
    category: "beach_hut",
    approval_status: "approved",
    is_available: true,
    time_zone: "Asia/Karachi",
    vendor: {
      owner_id: "vendor-owner",
      status: "approved",
      business_name: "Local Operator",
      contact_email: "vendor@example.test",
    },
    destination: { time_zone: "Asia/Karachi" },
  };
  let availabilityQueryIndex = 0;
  mocks.from.mockImplementation((table: string) => {
    if (table === "listings") {
      return query({ data: listing, error: null });
    }
    if (table === "listing_availability") {
      availabilityQueryIndex += 1;
      return availabilityQueryIndex === 1
        ? query({ data: [], error: null })
        : query({ data: null, error: null });
    }
    if (table === "platform_settings") {
      return query({ data: { value: true }, error: null });
    }
    if (table === "bookings") {
      return {
        insert: mocks.insert.mockImplementation(() => ({
          select: vi.fn(() => ({ single: mocks.bookingSingle })),
        })),
      };
    }
    throw new Error(`Unexpected booking table: ${table}`);
  });
  mocks.createSupabaseAdminClient.mockReturnValue({
    rpc: mocks.rpc,
    from: mocks.from,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("customer booking local-area continuity", () => {
  it("requires a local area before checking or creating a booking", async () => {
    const result = await createGuidedBooking(
      "customer-1",
      "customer@example.test",
      "Customer",
      bookingInput,
      null
    );

    expect(result).toMatchObject({ ok: false, status: 428 });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("checks local scope and booking availability before saving and notifying participants", async () => {
    const result = await createGuidedBooking(
      "customer-1",
      "customer@example.test",
      "Customer",
      bookingInput,
      localArea
    );

    expect(result).toMatchObject({
      ok: true,
      status: 201,
      booking: { id: "booking-created" },
    });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "search_local_listings",
      expect.objectContaining({
        p_latitude: localArea.latitude,
        p_longitude: localArea.longitude,
        p_listing_id: bookingInput.listing_id,
      })
    );
    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        customer_id: "customer-1",
        vendor_id: "vendor-local",
        listing_id: bookingInput.listing_id,
        currency: "PKR",
        status: "pending_approval",
      })
    );
    expect(mocks.dispatchNotification).toHaveBeenCalledTimes(2);
    expect(result.emailStatus).toEqual({ customer: "unconfigured", vendor: "unconfigured" });
  });
});
