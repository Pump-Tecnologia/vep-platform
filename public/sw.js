// Service worker do app: recebe push e abre a tela certa ao tocar.
self.addEventListener("push", (event) => {
  let dados = { titulo: "Aviso", corpo: "", url: "/" };
  try { dados = { ...dados, ...event.data.json() }; } catch {}
  event.waitUntil(
    self.registration.showNotification(dados.titulo, {
      body: dados.corpo,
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
