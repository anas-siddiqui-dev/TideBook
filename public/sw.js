// TideBook Service Worker — Offline-first shell caching with network-first for data.
// Version bump triggers reinstall and cache refresh.
const CACHE_VERSION = "tidebook-v1";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;

// App shell assets to cache on install
const SHELL_URLS = ["/", "/explore", "/safety", "/offline.html"];

// Never cache these paths — always network-only
const NETWORK_ONLY_PATTERNS = [
  /\/api\//,
  /supabase\.co/,
  /open-meteo\.com/,
  /_next\/webpack-hmr/,
];

// ---- Install ----
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        cache.addAll(SHELL_URLS).catch(() => {
          // Tolerate offline install — shell may not be available yet
        })
      )
      .then(() => self.skipWaiting())
  );
});

// ---- Activate ----
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("tidebook-") && k !== SHELL_CACHE && k !== STATIC_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// ---- Fetch ----
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET, cross-origin, and network-only patterns
  if (request.method !== "GET") return;
  if (url.origin !== self.location.origin) {
    if (NETWORK_ONLY_PATTERNS.some((p) => p.test(request.url))) return;
  }
  if (NETWORK_ONLY_PATTERNS.some((p) => p.test(url.pathname))) return;

  // Static Next.js build assets (_next/static) — cache-first
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request).then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  // Navigation requests — network-first, fall back to shell or offline page
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            caches.open(SHELL_CACHE).then((c) => c.put(request, res.clone()));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match("/offline.html"))
        )
    );
    return;
  }

  // Everything else — network-first, stale-while-revalidate from shell cache
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          caches.open(SHELL_CACHE).then((c) => c.put(request, res.clone()));
        }
        return res;
      })
      .catch(() => caches.match(request))
  );
});
