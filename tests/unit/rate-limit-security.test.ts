import { describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  getAgentIpRateLimitKey,
  getTrustedClientIp,
} from "@/lib/rate-limit";

describe("agent rate-limit identity", () => {
  it("does not accept spoofed, missing, or invalid forwarding headers as a trusted IP", () => {
    const forged = new Request("http://localhost/api/agents", {
      headers: {
        "x-forwarded-for": "198.51.100.10",
        "x-real-ip": "203.0.113.12",
        "cf-connecting-ip": "192.0.2.90",
      },
    });
    const missing = new Request("http://localhost/api/agents");
    const invalid = new Request("http://localhost/api/agents", {
      headers: { "x-forwarded-for": "not-an-ip" },
    });

    expect(getTrustedClientIp(forged)).toBeNull();
    expect(getTrustedClientIp(missing)).toBeNull();
    expect(getTrustedClientIp(invalid)).toBeNull();
    expect(getAgentIpRateLimitKey(forged)).toBe(getAgentIpRateLimitKey(missing));
    expect(getAgentIpRateLimitKey(invalid)).toBe(getAgentIpRateLimitKey(missing));
  });

  it("enforces the limit correctly for concurrent calls in one process", async () => {
    const key = `concurrency-test:${Date.now()}:${Math.random()}`;
    const results = await Promise.all(
      Array.from({ length: 25 }, () =>
        Promise.resolve(checkRateLimit(key, 9, 60_000))
      )
    );

    expect(results.filter((result) => result.allowed)).toHaveLength(9);
    expect(results.filter((result) => !result.allowed)).toHaveLength(16);
    expect(results.filter((result) => !result.allowed).every((result) => result.resetAt > Date.now())).toBe(true);
  });

  it("starts a fresh fixed window after the recorded reset time", () => {
    const key = `reset-test:${Date.now()}:${Math.random()}`;
    const initialTime = Date.now();
    vi.useFakeTimers();
    vi.setSystemTime(initialTime);
    try {
      expect(checkRateLimit(key, 1, 1_000).allowed).toBe(true);
      expect(checkRateLimit(key, 1, 1_000).allowed).toBe(false);
      vi.setSystemTime(initialTime + 1_001);
      expect(checkRateLimit(key, 1, 1_000).allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
