interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Process-local fixed-window limiter. Operations are synchronous and atomic
 * within one Node.js process, but counters are not shared across instances.
 * Distributed deployments need a shared atomic store (for example Redis).
 */
export function checkRateLimit(
  key: string,
  limit = 30,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const next: RateBucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, next);
    return { allowed: true, remaining: limit - 1, resetAt: next.resetAt };
  }

  if (existing.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * TideBook has no verified proxy integration or platform IP metadata in this
 * repository. Forwarding headers are client-controlled unless a trusted
 * ingress is explicitly configured, so do not treat them as client identity.
 */
export function getTrustedClientIp(request: Request): string | null {
  void request;
  return null;
}

/**
 * Without verified proxy metadata, all requests share a conservative route
 * bucket. This prevents spoofed headers from evading or poisoning the limiter.
 */
export function getAgentIpRateLimitKey(request: Request): string {
  const ip = getTrustedClientIp(request);
  return ip ? `agent-ip:${ip}` : "agent-ip:unverified-global";
}

// Retained for existing callers; those routes still require trusted ingress
// configuration before this header-derived value can be used as identity.
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
}
