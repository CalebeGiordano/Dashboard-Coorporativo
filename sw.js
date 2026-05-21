/* Service worker — cache de shell para uso offline (demonstração) */
var CACHE = "nexus-ops-v1";
var SHELL = [
  "./dashboard.html",
  "./css/dashboard.css",
  "./js/dashboard.js",
  "./js/nexus-live.js",
  "./manifest.json",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js",
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL).catch(function () {
        return Promise.resolve();
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys
          .filter(function (k) {
            return k !== CACHE;
          })
          .map(function (k) {
            return caches.delete(k);
          })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin && url.protocol !== "https:") return;
  e.respondWith(
    caches.match(e.request).then(function (cached) {
      var net = fetch(e.request)
        .then(function (res) {
          if (res && res.status === 200 && url.origin === self.location.origin) {
            var clone = res.clone();
            caches.open(CACHE).then(function (c) {
              c.put(e.request, clone);
            });
          }
          return res;
        })
        .catch(function () {
          return cached;
        });
      return cached || net;
    })
  );
});
