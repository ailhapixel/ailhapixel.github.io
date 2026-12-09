/* Ilha Pixel · service worker: deixa instalar como app, sempre busca a versão nova (rede primeiro) e mostra as notificações. */
const CACHE = "ilha-v1";
const BASE = ["/", "/passeio.html", "/forum.html", "/icone.png", "/app-192.png", "/logo.png", "/titulo.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// rede primeiro: quem abre o app sempre recebe a atualização; sem internet usa a última cópia das páginas
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(resp => {
    if (resp.ok && r.mode === "navigate") { const cp = resp.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
    return resp;
  }).catch(() => caches.match(r, { ignoreSearch: r.mode === "navigate" })));
});
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { corpo: e.data ? e.data.text() : "" }; }
  const titulo = String(d.titulo || "Ilha Pixel 🏝️").slice(0, 80);
  e.waitUntil(self.registration.showNotification(titulo, {
    body: String(d.corpo || "Tem novidade na ilha!").slice(0, 240),
    icon: "/app-192.png", badge: "/app-192.png", tag: d.tag || "ilha",
    data: { url: typeof d.url === "string" && d.url.startsWith("/") ? d.url : "/passeio.html?app=1" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const alvo = new URL(e.notification.data && e.notification.data.url || "/passeio.html", location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => {
    for (const w of ws) if (w.url.startsWith(location.origin) && "focus" in w) { w.navigate(alvo).catch(() => {}); return w.focus(); }
    return self.clients.openWindow(alvo);
  }));
});
