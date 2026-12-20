"use client";

import { useEffect, useState } from "react";

const CHAVE = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function base64ParaBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

type Estado = "carregando" | "sem-suporte" | "instalar-ios" | "desativado" | "ativo" | "bloqueado";

/**
 * Botão para o líder ligar os lembretes no celular. No iPhone o push só
 * funciona com o app adicionado à Tela de Início (PWA).
 */
export function AtivarPush() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !CHAVE) {
        setEstado(ios && !standalone ? "instalar-ios" : "sem-suporte");
        return;
      }
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setEstado(sub ? "ativo" : "desativado");
    })();
  }, []);

  async function ativar() {
    setErro(null);
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") return setEstado("bloqueado");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(CHAVE) });
      const r = await fetch("/api/push/inscricao", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!r.ok) throw new Error((await r.json()).error ?? "falha");
      setEstado("ativo");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu pra ativar");
    }
  }

  if (estado === "carregando" || estado === "ativo") return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      {estado === "desativado" && (
        <div className="flex items-center justify-between gap-3">
          <span>Ative os lembretes pra não esquecer nenhum passo da célula.</span>
          <button onClick={ativar} className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white">
            Ativar
          </button>
        </div>
      )}
      {estado === "instalar-ios" && (
        <span>No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”. Abra pelo ícone pra ativar os lembretes.</span>
      )}
      {estado === "bloqueado" && <span>Notificações bloqueadas. Libere nas configurações do navegador pra receber os lembretes.</span>}
      {estado === "sem-suporte" && <span>Este navegador não recebe notificações. Use o Chrome no Android ou o app instalado no iPhone.</span>}
      {erro && <p className="mt-1 text-red-700">{erro}</p>}
    </div>
  );
}
