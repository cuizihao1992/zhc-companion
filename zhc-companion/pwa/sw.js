const CACHE_NAME = "zhc-bible-pwa-v3";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./data/books.js",
  "./data/books/1Chr.js",
  "./data/books/1Cor.js",
  "./data/books/1John.js",
  "./data/books/1Kgs.js",
  "./data/books/1Pet.js",
  "./data/books/1Sam.js",
  "./data/books/1Thess.js",
  "./data/books/1Tim.js",
  "./data/books/2Chr.js",
  "./data/books/2Cor.js",
  "./data/books/2John.js",
  "./data/books/2Kgs.js",
  "./data/books/2Pet.js",
  "./data/books/2Sam.js",
  "./data/books/2Thess.js",
  "./data/books/2Tim.js",
  "./data/books/3John.js",
  "./data/books/Acts.js",
  "./data/books/Amos.js",
  "./data/books/Col.js",
  "./data/books/Dan.js",
  "./data/books/Deut.js",
  "./data/books/Eccl.js",
  "./data/books/Eph.js",
  "./data/books/Esth.js",
  "./data/books/Exod.js",
  "./data/books/Ezek.js",
  "./data/books/Ezra.js",
  "./data/books/Gal.js",
  "./data/books/Gen.js",
  "./data/books/Hab.js",
  "./data/books/Hag.js",
  "./data/books/Heb.js",
  "./data/books/Hos.js",
  "./data/books/Isa.js",
  "./data/books/Jas.js",
  "./data/books/Jer.js",
  "./data/books/Job.js",
  "./data/books/Joel.js",
  "./data/books/John.js",
  "./data/books/Jonah.js",
  "./data/books/Josh.js",
  "./data/books/Jude.js",
  "./data/books/Judg.js",
  "./data/books/Lam.js",
  "./data/books/Lev.js",
  "./data/books/Luke.js",
  "./data/books/Mal.js",
  "./data/books/Mark.js",
  "./data/books/Matt.js",
  "./data/books/Mic.js",
  "./data/books/Nah.js",
  "./data/books/Neh.js",
  "./data/books/Num.js",
  "./data/books/Obad.js",
  "./data/books/Phil.js",
  "./data/books/Phlm.js",
  "./data/books/Prov.js",
  "./data/books/Ps.js",
  "./data/books/Rev.js",
  "./data/books/Rom.js",
  "./data/books/Ruth.js",
  "./data/books/Song.js",
  "./data/books/Titus.js",
  "./data/books/Zech.js",
  "./data/books/Zeph.js",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      ),
    ]),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (!["http:", "https:"].includes(url.protocol)) return;

  event.respondWith(
    caches.match(event.request).then((cached) =>
      cached || fetch(event.request).then(async (response) => {
        if (response.ok) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(event.request, response.clone());
          } catch {
            // ignore cache write failures
          }
        }
        return response;
      }),
    ),
  );
});
