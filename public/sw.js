// Keeps the app opening when the hotspot drops: network first, saved copy as backup.
const CACHE = "road-trip-v11";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./img/banana.jpg", "./img/applesauce.jpg", "./img/yog-straw.jpg", "./img/yog-sb.jpg", "./img/dor-nacho.jpg", "./img/dor-ranch.jpg", "./img/cheetos.jpg", "./img/cheese.jpg", "./img/beef.jpg", "./img/granola.jpg", "./img/juice.jpg"])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).pathname.startsWith("/api/")) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok || res.type === "opaque") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined)))
  );
});
