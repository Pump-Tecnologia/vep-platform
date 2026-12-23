"use client";

import { useEffect, useState } from "react";
import { Icone } from "@/components/icone";

/** Liga o service worker (telas do app abrem sem sinal) e avisa quando está sem internet. */
export function AppOffline() {
  const [fora, setFora] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const ver = () => setFora(!navigator.onLine);
    ver();
    window.addEventListener("online", ver);
    window.addEventListener("offline", ver);
    return () => { window.removeEventListener("online", ver); window.removeEventListener("offline", ver); };
  }, []);
  if (!fora) return null;
  return <div role="status" className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-tinta px-4 py-2 text-sm font-semibold text-white"><Icone nome="semsinal" />Sem internet</div>;
}

/** Guarda a tela no aparelho agora, pra abrir no acampamento sem sinal. */
export function GuardarTela() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !navigator.onLine) return;
    const url = location.pathname;
    navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ tipo: "guardar", url })).catch(() => {});
  }, []);
  return null;
}

/** Ao sair da conta: nada da pessoa fica no aparelho. */
export async function limparAparelho() {
  if ("caches" in window) await Promise.all((await caches.keys()).filter((k) => k.startsWith("app-")).map((k) => caches.delete(k)));
  Object.keys(localStorage).filter((k) => k.startsWith("app:")).forEach((k) => localStorage.removeItem(k));
}
