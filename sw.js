/* Offline-Cache: nach dem ersten Laden läuft die App auch ohne Internet.
   Strategie: immer zuerst das Netz fragen (ohne Browser-Cache, damit Korrekturen sofort ankommen),
   bei schlechtem Netz nach 4 s die gespeicherte Version nehmen. */
var CACHE = "ave-maria-v34";
var FILES = ["./", "index.html", "style.css", "data.js", "theory.js", "audio.js", "app.js", "manifest.json", "icon-180.png", "icon-192.png", "icon-512.png", "fonts/source-serif-4-600-latin.woff2"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(new Promise(function (resolve) {
    var done = false;
    function fromCache() {
      return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || (req.mode === "navigate" ? caches.match("./") : undefined); });
    }
    var timer = setTimeout(function () {
      fromCache().then(function (r) { if (r && !done) { done = true; resolve(r); } });
    }, 4000);
    var net;
    try { net = fetch(req, { cache: "no-cache" }); } catch (err) { net = fetch(req); }
    net.then(function (r) {
      clearTimeout(timer);
      if (r && r.ok) {
        var copy = r.clone();
        var save = caches.open(CACHE).then(function (c) { return c.put(req, copy); }).catch(function () {});
        try { e.waitUntil(save); } catch (err) {}
        if (!done) { done = true; resolve(r); }
      } else {
        // Serverfehler: lieber die gespeicherte Version zeigen
        fromCache().then(function (c) { if (!done) { done = true; resolve(c || r); } });
      }
    }).catch(function () {
      clearTimeout(timer);
      fromCache().then(function (r) { if (!done) { done = true; resolve(r || Response.error()); } });
    });
  }));
});
