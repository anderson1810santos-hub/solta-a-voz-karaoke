"use strict";
// Com internet, vale sempre a versão mais nova do site; sem internet, a última guardada.
const GUARDA = "solta-a-voz";
const ehFonte = (u) => /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);

// Uma cópia por arquivo: a versão nova (?v=) substitui a antiga.
async function guardar(chave, resposta) {
  const c = await caches.open(GUARDA), u = new URL(chave, location);
  if (u.origin === location.origin) for (const k of await c.keys()) {
    const v = new URL(k.url);
    if (v.origin === u.origin && v.pathname === u.pathname && v.search !== u.search) await c.delete(k);
  }
  await c.put(chave, resposta);
}

self.addEventListener("install", (e) => e.waitUntil((async () => {
  const pagina = await fetch("./", { cache: "reload" });
  const html = await pagina.clone().text();
  await guardar("./", pagina);
  const pecas = [...html.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css)\?v=\d+)"/g)].map((m) => m[1]);
  await Promise.all(pecas.map(async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(p); await guardar(p, r); }));
  await self.skipWaiting();
})()));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || !(u.origin === location.origin || ehFonte(u))) return;
  // A página é a mesma com ou sem ?musica= e ?camera=.
  const chave = e.request.mode === "navigate" || u.href.split("?")[0] === self.registration.scope ? "./" : e.request;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r.ok || r.type === "opaque") e.waitUntil(guardar(chave, r.clone()).catch(() => {}));
      return r;
    } catch (erro) {
      const c = await caches.open(GUARDA);
      const r = await c.match(chave) || await c.match(chave, { ignoreSearch: true });
      if (r) return r;
      throw erro;
    }
  })());
});
