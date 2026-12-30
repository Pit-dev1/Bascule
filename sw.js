// =====================================================================
//  SERVICE WORKER
//  1) Hors ligne : garde une copie de l'appli sur le téléphone.
//  2) Mises à jour : l'appli demande TOUJOURS la dernière version au
//     serveur quand il y a du réseau. Plus besoin de changer les ?v=
//     ni de toucher à ce fichier après une modification.
//  3) Notifications : reçoit et affiche les rappels sport / pesée.
// =====================================================================

const CACHE = "bascule-appli";
const CACHE_CDN = "bascule-cdn";
const ATTENTE_RESEAU = 4000; // ms : au-delà, on prend la copie (réseau faible)

// Fichiers copiés dès l'installation (l'appli doit pouvoir démarrer sans réseau)
const FICHIERS = [
  "./", "index.html", "manifest.json", "icone.svg", "icone-180.png", "icone-512.png",
  "css/style.css", "fonts/manrope.woff2",
  "js/page.js", "js/icones.js", "js/config.js", "js/exercices.js", "js/animations.js", "js/programme.js", "js/progression.js",
  "js/chrono.js", "js/calories.js", "js/repas.js", "js/analyse.js", "js/plats.js", "js/coach.js", "js/bilan.js", "js/recettes.js", "js/conditionnements.js", "js/menus.js", "js/courses.js", "js/tickets.js", "js/scan-placard.js", "js/db.js", "js/app.js", "js/garmin.js", "js/ajout.js", "js/mocap.js", "js/exos3d.js", "js/vendor/exercices3d/lecteur.js",
  "js/vendor/three/three.module.min.js", "js/vendor/three/GLTFLoader.js", "js/vendor/three/BufferGeometryUtils.js", "js/vendor/three/meshopt_decoder.module.js",
  "data/ciqual.json",
];
// Bibliothèques externes gardées aussi en copie
const CDN = ["https://cdn.jsdelivr.net/"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // un fichier manquant ne doit pas bloquer l'installation
    await Promise.all(FICHIERS.map((f) => fetch(f, { cache: "no-cache" })
      .then((r) => r.ok && c.put(f, r)).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.endsWith("/sw.js")) return;
    e.respondWith(reseauDabord(req));
  } else if (CDN.some((d) => req.url.startsWith(d))) {
    e.respondWith(copieDabord(req));
  }
  // le reste (Supabase, Open Food Facts…) passe directement par le réseau
});

// Fichiers de l'appli : dernière version du serveur, sinon la copie
async function reseauDabord(req) {
  const c = await caches.open(CACHE);
  const cle = cleCache(req);
  const reseau = fetch(req.mode === "navigate" ? req.url : req, { cache: "no-cache" })
    .then((r) => { if (r.ok) c.put(cle, r.clone()); return r; });
  reseau.catch(() => {}); // évite une erreur en console si on a déjà répondu avec la copie
  const copie = () => c.match(cle, { ignoreSearch: true })
    .then((r) => r || (req.mode === "navigate" ? c.match("index.html") : undefined));
  try {
    return await Promise.race([
      reseau,
      new Promise((ok, ko) => setTimeout(() => copie().then((r) => r ? ok(r) : ko()), ATTENTE_RESEAU)),
    ]);
  } catch (err) {
    const r = await copie();
    if (r) return r;
    return reseau; // pas de copie : on attend le réseau jusqu'au bout
  }
}

// Bibliothèques externes : la copie tout de suite, mise à jour en arrière-plan
async function copieDabord(req) {
  const c = await caches.open(CACHE_CDN);
  const copie = await c.match(req);
  const reseau = fetch(req).then((r) => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; });
  if (copie) { reseau.catch(() => {}); return copie; }
  return reseau;
}

// Même fichier quel que soit le ?v= ou le #… de l'adresse
function cleCache(req) {
  const u = new URL(req.url);
  u.search = ""; u.hash = "";
  if (req.mode === "navigate" && u.pathname.endsWith("/")) u.pathname += "index.html";
  return u.href;
}

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { corps: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titre || "Bascule", {
    body: d.corps || "",
    icon: "icone-180.png",
    badge: "icone-180.png",
    tag: d.tag || "bascule",
    data: { url: d.url || "./" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const cible = new URL(e.notification.data.url || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const f of fenetres) { if ("focus" in f) { await f.navigate(cible).catch(() => {}); return f.focus(); } }
    return self.clients.openWindow(cible);
  })());
});
