/* Emeng Couple Care — service worker (network-first untuk aset statis;
 * API TIDAK PERNAH di-cache).
 *
 * Versi sebelumnya men-cache SEMUA GET termasuk /api/pets/... — di
 * hosting itu membuat data terasa basi (status/presence/musik mundur ke
 * salinan lama saat jaringan tersendat) dan mencampur response
 * terautentikasi ke cache. Sekarang hanya aset statis same-origin yang
 * boleh masuk cache; semua /api/ selalu network.
 */
const CACHE = "emeng-runtime-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableStatic(url) {
  if (url.origin !== self.location.origin) return false;
  const p = url.pathname;
  return (
    p.startsWith("/_next/static/") ||
    p.startsWith("/assets/") ||
    p.startsWith("/icons/") ||
    p === "/manifest.webmanifest"
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  // API & navigasi selalu jaringan langsung — tidak pernah disajikan
  // dari cache (data permainan harus selalu segar dari server).
  if (url.pathname.startsWith("/api/") || request.mode === "navigate") return;
  if (!isCacheableStatic(url)) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches
            .open(CACHE)
            .then((cache) => cache.put(request, copy))
            .catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
