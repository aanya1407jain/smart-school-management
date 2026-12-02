/*
 * Offline demo service worker. Registered ONLY by the offline demo build
 * (NEXT_PUBLIC_OFFLINE_DEMO=1, see src/features/auth/offline-demo.tsx);
 * that build has no backend and no real school data.
 *
 *  - "precache" message: download every demo page (/offline-routes), every build
 *    file (/offline-assets) and the demo school's data (/offline-db.json),
 *    reporting progress to the page.
 *  - Pages, Next.js payloads and static files are served from the cache first
 *    (the demo data lives in the browser, so nothing here goes stale except on
 *    a redeploy) and refreshed in the background when the network is up.
 *  - A page payload that is neither cached nor reachable gets a 503, which makes
 *    Next.js fall back to a full page load, served from the cache.
 */
const CACHE = "atrium-offline-v2";
const ASSET_RE = /\/_next\/static\/[^"'\s)\\]+/g;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function broadcast(data) {
  for (const client of await self.clients.matchAll({ includeUncontrolled: true })) client.postMessage(data);
}

let precaching = null;
async function precacheAll() {
  const cache = await caches.open(CACHE);
  const { routes } = await (await fetch("/offline-routes", { cache: "no-store" })).json();
  const assets = new Set();
  let done = 0;
  let failed = 0;
  const total = routes.length;

  async function getPage(route) {
    try {
      const res = await fetch(route, { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) throw new Error(String(res.status));
      const html = await res.clone().text();
      for (const m of html.match(ASSET_RE) ?? []) assets.add(m.replace(/&amp;/g, "&"));
      await cache.put(route, res);
    } catch {
      failed++;
    }
    done++;
    if (done % 5 === 0 || done === total) await broadcast({ type: "offline-progress", done, total });
  }

  // A few requests at a time: fast on good Wi-Fi, gentle on the server.
  const queue = [...routes];
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await getPage(queue.shift()); }));

  // JS chunks, CSS and fonts referenced by the pages (CSS can reference fonts in turn).
  async function getAsset(url) {
    if (await cache.match(url)) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      if (url.endsWith(".css")) for (const m of (await res.clone().text()).match(ASSET_RE) ?? []) if (!assets.has(m)) { assets.add(m); pending.push(m); }
      await cache.put(url, res);
    } catch { /* retried on next download */ }
  }
  // Every build file (/offline-assets, listed at build time): includes the in-browser
  // backend's worker and the chunks it loads on demand, which no page references directly.
  try {
    const { files } = await (await fetch("/offline-assets", { cache: "no-store" })).json();
    for (const f of files) assets.add(f);
  } catch { /* older build without the list: page-referenced files only */ }
  const pending = [...assets, "/offline-db.json", "/manifest.webmanifest", "/favicon.svg", "/icons/apple-touch-icon.png"];
  await Promise.all(Array.from({ length: 6 }, async () => { while (pending.length) await getAsset(pending.shift()); }));

  await broadcast({ type: "offline-done", total, failed });
}

self.addEventListener("message", (event) => {
  if (event.data?.type !== "precache") return;
  precaching ??= precacheAll().catch((err) => broadcast({ type: "offline-error", message: String(err) })).finally(() => { precaching = null; });
  event.waitUntil(precaching);
});

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

/** Cached copy first (refreshed in the background); otherwise the network, briefly. */
async function cacheFirst(request, key, timeoutMs) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(key, { ignoreVary: true });
  const refresh = fetch(request).then((res) => {
    if (res.ok && res.type === "basic") cache.put(key, res.clone());
    return res;
  });
  if (cached) {
    refresh.catch(() => {});
    return cached;
  }
  return withTimeout(refresh, timeoutMs);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname === "/offline-routes" || url.pathname === "/sw.js") return;

  // Next.js page payloads (client-side navigation and prefetch). `_rsc` hashes every header
  // the payload depends on, so the full URL is a safe cache key.
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) {
    event.respondWith(cacheFirst(request, request.url, 4000).catch(() => new Response("offline", { status: 503 })));
    return;
  }

  // Full page loads: the cached page for this path (query strings are client-side filters).
  if (request.mode === "navigate") {
    event.respondWith(
      cacheFirst(request, url.pathname, 8000).catch(async () =>
        (await caches.match(url.pathname, { ignoreVary: true })) ??
        new Response("<h1>Offline</h1><p>This page was not downloaded yet. Go back and try another one.</p>", { status: 503, headers: { "Content-Type": "text/html" } })),
    );
    return;
  }

  // Build files never change under the same name; other public files rarely do.
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/offline-db.json" || /\.(?:svg|png|ico|webmanifest|woff2?)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request, request.url, 15000));
  }
});
