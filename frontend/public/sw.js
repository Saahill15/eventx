/* Keeps the gate page and its files on the phone so it opens without internet. Registered for /gate only; API calls are never stored. */
const CACHE = "hiveout-gate-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("hiveout-gate-") && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

async function keep(url) {
  const cache = await caches.open(CACHE);
  if (url !== "/gate" && (await cache.match(url))) return;
  const response = await fetch(url, { cache: url === "/gate" ? "reload" : "default" });
  if (!response.ok || response.redirected) throw new Error(url);
  await cache.put(url, response);
}

self.addEventListener("message", (event) => {
  if (event.data?.type !== "keep") return;
  event.waitUntil(Promise.all(event.data.urls.map(keep)).then(() => true, () => false).then((ok) => event.ports[0]?.postMessage(ok)));
});

/** The newest page when the network answers quickly, the saved one when it does not. */
async function page(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match("/gate");
  try {
    const response = await fetch(request, saved ? { signal: AbortSignal.timeout(3000) } : undefined);
    if (response.ok && !response.redirected) await cache.put("/gate", response.clone());
    return response.ok || !saved ? response : saved;
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

async function file(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") { if (url.pathname === "/gate") event.respondWith(page(request)); return; }
  if (url.pathname.startsWith("/_next/static/") || /\.(png|ico|webmanifest)$/.test(url.pathname)) event.respondWith(file(request));
});
