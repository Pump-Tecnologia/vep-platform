// Service worker do app: recebe push, abre a tela certa ao tocar e faz o app abrir sem sinal.
const TELAS = "app-telas-v1"; // páginas da pessoa: apagadas ao sair da conta
const ARQUIVOS = "arquivos-v1"; // js, css e fontes: o nome muda a cada versão

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => ![TELAS, ARQUIVOS].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  ),
);

const semSinal = () =>
  new Response(
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sem internet</title><body style="font:500 1.2rem system-ui;display:grid;place-content:center;gap:1rem;min-height:90vh;background:#f1efe9;margin:0;text-align:center;color:#16150f"><p>Sem internet</p><a href="" style="padding:1rem 1.5rem;border-radius:99px;background:#16150f;color:#fff;text-decoration:none">Tentar de novo</a>',
    { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
  );

async function guardar(url, resposta) {
  // Redirecionou (sessão caiu) ou deu erro: não guarda por cima da tela boa
  if (!resposta.ok || resposta.redirected || !(resposta.headers.get("content-type") || "").includes("text/html")) return;
  const c = await caches.open(TELAS);
  await c.put(url, resposta);
  const chaves = await c.keys();
  if (chaves.length > 40) await c.delete(chaves[0]);
}

async function tela(req) {
  const url = new URL(req.url).pathname;
  const rede = fetch(req).then((r) => {
    const copia = r.clone();
    guardar(url, copia).catch(() => {});
    return r;
  });
  const guardada = await caches.match(url, { cacheName: TELAS });
  if (!guardada) return rede.catch(semSinal);
  // Sinal ruim de acampamento: depois de 4 s mostra a guardada
  return Promise.race([rede, new Promise((ok) => setTimeout(() => ok(guardada.clone()), 4000))]).catch(() => guardada);
}

async function arquivo(req) {
  const c = await caches.open(ARQUIVOS);
  const tem = await c.match(req);
  if (tem) return tem;
  const r = await fetch(req);
  if (r.ok) {
    c.put(req, r.clone());
    c.keys().then((ks) => ks.length > 300 && c.delete(ks[0]));
  }
  return r;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate" && (url.pathname === "/app" || url.pathname.startsWith("/app/"))) e.respondWith(tela(e.request));
  else if (url.pathname.startsWith("/_next/static/")) e.respondWith(arquivo(e.request));
});

self.addEventListener("message", (e) => {
  if (e.data?.tipo !== "guardar" || typeof e.data.url !== "string" || !e.data.url.startsWith("/app")) return;
  e.waitUntil(fetch(e.data.url, { credentials: "same-origin", headers: { accept: "text/html" } }).then((r) => guardar(e.data.url, r)).catch(() => {}));
});

self.addEventListener("push", (event) => {
  let dados = { titulo: "Aviso", corpo: "", url: "/" };
  try { dados = { ...dados, ...event.data.json() }; } catch {}
  event.waitUntil(
    self.registration.showNotification(dados.titulo, {
      body: dados.corpo,
      icon: "/icones/192.png",
      badge: "/icones/selo.png",
      data: { url: dados.url },
      tag: dados.id,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((abas) => {
      const aberta = abas.find((a) => a.url === url);
      if (aberta) return aberta.focus();
      return clients.openWindow(url);
    }),
  );
});
