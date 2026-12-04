import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentAuthContext: vi.fn(),
  createAgentSession: vi.fn(),
  finalizeSession: vi.fn(),
  logToolCall: vi.fn(),
  runTravelPlannerTool: vi.fn(),
  runSafetyTool: vi.fn(),
  runBookingTool: vi.fn(),
  providerNext: vi.fn(),
}));

vi.mock("@/lib/services/auth.service", () => ({
  getCurrentAuthContext: mocks.getCurrentAuthContext,
}));

vi.mock("@/lib/agents/agent-logger", () => ({
  createAgentSession: mocks.createAgentSession,
  finalizeSession: mocks.finalizeSession,
  logToolCall: mocks.logToolCall,
}));

vi.mock("@/lib/agents/gemini-client", () => ({ AGENT_MODEL: "test-model" }));

vi.mock("@/lib/agents/openrouter-client", () => ({
  getOpenRouterApiKey: () => process.env.OPENROUTER_API_KEY?.trim() || null,
  OpenRouterAgentClient: class {
    model = "test-model";

    next = mocks.providerNext;

    appendToolResults() {}

    history() {
      return [];
    }
  },
}));

vi.mock("@/lib/agents/tools/travel-planner-tools", () => ({
  travelPlannerToolDeclarations: [{ functionDeclarations: [] }],
  runTravelPlannerTool: mocks.runTravelPlannerTool,
}));

vi.mock("@/lib/agents/tools/safety-tools", () => ({
  safetyAgentToolDeclarations: [{ functionDeclarations: [] }],
  runSafetyTool: mocks.runSafetyTool,
}));

vi.mock("@/lib/agents/tools/booking-tools", () => ({
  bookingAgentToolDeclarations: [{ functionDeclarations: [] }],
  runBookingTool: mocks.runBookingTool,
}));

import { POST } from "@/app/api/agents/route";
import { createSignedLocationToken } from "@/lib/services/customer-location.service";

const travelRequest = {
  agentType: "travel_planner",
  message: "Find a coastal destination",
};

function request(body: BodyInit | null, headers: HeadersInit = {}) {
  const token = createSignedLocationToken(24.8607, 66.975);
  if (!token) throw new Error("Agent test location token could not be created.");
  return new Request("http://localhost/api/agents", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: `tidebook_local_area=${encodeURIComponent(token)}`,
      ...headers,
    },
    body,
  });
}

function authContext(userId: string) {
  return {
    userId,
    email: `${userId}@example.test`,
    profile: { full_name: "Test User" },
    vendor: null,
  };
}

beforeEach(() => {
  vi.stubEnv("CUSTOMER_LOCATION_SECRET", "agent-route-location-secret");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("OPENROUTER_API_KEY", "test-provider-key");
  mocks.getCurrentAuthContext.mockReset().mockResolvedValue(null);
  mocks.createAgentSession.mockReset().mockResolvedValue("session-test");
  mocks.finalizeSession.mockReset().mockResolvedValue(undefined);
  mocks.logToolCall.mockReset().mockResolvedValue(undefined);
  mocks.runTravelPlannerTool.mockReset().mockResolvedValue({
    result: { destinations: [] },
  });
  mocks.runSafetyTool.mockReset().mockResolvedValue({ result: [] });
  mocks.runBookingTool.mockReset().mockResolvedValue({ result: { confirmed: true } });
  mocks.providerNext.mockReset().mockResolvedValue({
    text: "Here is a safe response.",
    toolCalls: [],
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/agents request security", () => {
  it("rejects oversized declared bodies before reading them", async () => {
    const response = await POST(
      request(JSON.stringify(travelRequest), { "content-length": String(32 * 1024 + 1) })
    );

    expect(response.status).toBe(413);
    expect(mocks.getCurrentAuthContext).not.toHaveBeenCalled();
    expect(mocks.providerNext).not.toHaveBeenCalled();
  });

  it("enforces the actual byte limit on streamed bodies without Content-Length", async () => {
    const payload = new TextEncoder().encode("x".repeat(32 * 1024 + 1));
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(payload);
      },
      cancel() {
        cancelled = true;
      },
    });
    const streamedRequest = new Request("http://localhost/api/agents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit);

    const response = await POST(streamedRequest);
    expect(response.status).toBe(413);
    expect(cancelled).toBe(true);
    expect(mocks.providerNext).not.toHaveBeenCalled();
  });

  it("uses the streamed byte count when Content-Length is understated", async () => {
    const payload = new TextEncoder().encode("x".repeat(32 * 1024 + 1));
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(payload);
      },
    });
    const streamedRequest = new Request("http://localhost/api/agents", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": "1",
      },
      body: stream,
      duplex: "half",
    } as RequestInit);

    expect((await POST(streamedRequest)).status).toBe(413);
    expect(mocks.providerNext).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON and unsupported content types", async () => {
    const malformed = await POST(request("{"));
    const wrongType = await POST(
      request(JSON.stringify(travelRequest), { "content-type": "text/plain" })
    );

    expect(malformed.status).toBe(400);
    expect(wrongType.status).toBe(400);
    expect(mocks.getCurrentAuthContext).not.toHaveBeenCalled();
    expect(mocks.providerNext).not.toHaveBeenCalled();
  });

  it("rejects invalid schemas before authentication or agent execution", async () => {
    const response = await POST(
      request(JSON.stringify({ ...travelRequest, unexpected: "value" }))
    );

    expect(response.status).toBe(400);
    expect(mocks.getCurrentAuthContext).not.toHaveBeenCalled();
    expect(mocks.providerNext).not.toHaveBeenCalled();
  });

  it("preserves successful agent response behavior", async () => {
    const response = await POST(request(JSON.stringify(travelRequest)));
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result).toMatchObject({
      agentType: "travel_planner",
      response: "Here is a safe response.",
      aiConfigured: true,
      provider: "openrouter",
    });
  });

  it("returns a generic 5xx without provider error details", async () => {
    mocks.providerNext.mockRejectedValue(new Error("secret provider diagnostic"));
    const response = await POST(request(JSON.stringify(travelRequest)));
    const body = await response.text();

    expect(response.status).toBe(502);
    expect(body).toBe(JSON.stringify({ error: "The agent could not complete this request." }));
    expect(body).not.toContain("secret provider diagnostic");
  });

  it("forwards server confirmation data to booking tools", async () => {
    const userId = "user-booking-test";
    mocks.getCurrentAuthContext.mockResolvedValue(authContext(userId));
    mocks.providerNext
      .mockResolvedValueOnce({
        text: "",
        toolCalls: [{ name: "confirm_and_create_booking", args: {} }],
      })
      .mockResolvedValueOnce({ text: "Booking action checked.", toolCalls: [] });

    const response = await POST(
      request(
        JSON.stringify({
          agentType: "booking_assistant",
          message: "Confirm my booking",
          confirmationGranted: true,
          pendingActionId: "123e4567-e89b-42d3-a456-426614174000",
        })
      )
    );

    expect(response.status).toBe(200);
    expect(mocks.runBookingTool).toHaveBeenCalledWith(
      "confirm_and_create_booking",
      {},
      expect.objectContaining({
        userId,
        confirmationGranted: true,
        pendingActionId: "123e4567-e89b-42d3-a456-426614174000",
      })
    );
  });

  it("enforces the authenticated-user quota and returns Retry-After", async () => {
    mocks.getCurrentAuthContext.mockResolvedValue(authContext("user-limit-test"));
    const responses = [];
    for (let index = 0; index < 21; index += 1) {
      responses.push(await POST(request(JSON.stringify(travelRequest))));
    }

    expect(responses.slice(0, 20).every((response) => response.status === 200)).toBe(true);
    expect(responses[20]?.status).toBe(429);
    expect(responses[20]?.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("keeps the conservative route-wide limit despite spoofed forwarding headers", async () => {
    let lastResponse: Response | undefined;
    for (let index = 0; index < 41; index += 1) {
      lastResponse = await POST(
        request(JSON.stringify(travelRequest), {
          "x-forwarded-for": `198.51.100.${index + 1}`,
          "x-real-ip": `203.0.113.${index + 1}`,
        })
      );
    }

    expect(lastResponse?.status).toBe(429);
    expect(lastResponse?.headers.get("retry-after")).toMatch(/^\d+$/);
  });
});
