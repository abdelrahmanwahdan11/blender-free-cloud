const CACHE_NAME = "aura-orb-v9";
const PRECACHE = [
  "../index.html",
  "../ball_game.html",
  "../car_game.html",
  "../camel_game.html",
  "../game.html",
  "./style.css",
  "./game.js",
  "./audio.js",
  "../car/style.css",
  "../car/game.js",
  "../car/audio.js",
  "../camel/style.css",
  "../camel/game.js",
  "../camel/audio.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "../assets/ball_steel.glb",
  "../assets/ball_rubber.glb",
  "../assets/ball_glass.glb",
  "../assets/arena_level.glb",
  "../assets/level_data.json",
  "../assets/level2_obstacles.glb",
  "../assets/level2_data.json",
  "../assets/race_car.glb",
  "../assets/highway_props.glb",
  "../assets/repair_wrench.glb",
  "../assets/car_preview.png",
  "../assets/camel.glb",
  "../assets/desert_props.glb",
  "../assets/camel_preview.png",
  "../assets/textures/ice_albedo.webp",
  "../assets/textures/ice_normal.webp",
  "../assets/textures/ice_rough.webp",
  "../assets/textures/marble_albedo.webp",
  "../assets/textures/marble_normal.webp",
  "../assets/textures/marble_rough.webp",
  "../assets/textures/wood_albedo.webp",
  "../assets/textures/wood_normal.webp",
  "../assets/textures/wood_rough.webp",
  "../assets/textures/turf_albedo.webp",
  "../assets/textures/turf_normal.webp",
  "../assets/textures/turf_rough.webp"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

// Network-First strategy for ALL same-origin game files and 3D assets (cache-busting)
// Falls back to Cache Storage only when offline.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const freshRes = await fetch(req, { cache: "no-store" });
        if (freshRes && freshRes.ok) {
          cache.put(req, freshRes.clone()).catch(() => {});
        }
        return freshRes;
      } catch (_err) {
        const cached = await cache.match(req);
        if (cached) return cached;
        throw _err;
      }
    })()
  );
});
