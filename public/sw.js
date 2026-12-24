// Balaji Telecom Fiber DP Map — offline sahayata.
// Net na ho tab bhi app khule aur aakhri jaankari dikhe.
// Niyam:
// - Map ki tasveer (OpenStreetMap tile) cache NAHI hoti — tile ke niyam ke khilaf hai.
// - Login/code/backup/photo wale jawab cache NAHI hote — gupt cheez offline nahi rakhi jati.
// - Sirf app ke hisse aur aakhri data (DP/Tower/Customer/Cable/Pole-Joint) rehta hai.

const CACHE_NAME = "balaji-fiber-map-v1";
const DATA_CACHE = "balaji-fiber-map-data-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

function isSecretPath(pathname) {
  return (
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/backup") ||
    pathname.startsWith("/api/photos") ||
    pathname.startsWith("/api/activity")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Dusri site ki cheez (map tile samet) — seedha net se, cache kabhi nahi.
  if (url.origin !== self.location.origin) return;

  // Gupt jawab — seedha net se, cache kabhi nahi.
  if (isSecretPath(url.pathname)) return;

  // Data wale jawab: pehle net (taaza data), net na ho to aakhri jaankari.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(DATA_CACHE);
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ error: "Offline hai, aakhri jaankari bhi nahi mili." }),
            { status: 503, headers: { "Content-Type": "application/json" } }
          );
        }
      })()
    );
    return;
  }

  // Page khulna: pehle net, net na ho to wahi page cache se.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await caches.match(request);
          if (cached) return cached;
          const mapPage = await caches.match("/map");
          if (mapPage) return mapPage;
          return new Response(
            "<!doctype html><html lang=\"hi\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Offline</title><body style=\"font-family:sans-serif;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center\"><div><h1>Offline hai</h1><p>Net nahi hai aur aakhri jaankari is phone/computer mein nahi mili. Ek baar net ke saath app kholo, phir offline bhi chalegi.</p></div></body></html>",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        }
      })()
    );
    return;
  }

  // App ke hisse (JS/CSS/tasveer): cache se tez, peeche net se taaza.
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      const network = fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })()
  );
});
