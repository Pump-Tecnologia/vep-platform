"use client";

import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { useEffect, useState } from "react";

const CHAVE = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function base64ParaBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

type Estado = "carregando" | "adiado" | "sem-suporte" | "instalar-ios" | "desativado" | "ativo" | "bloqueado";

const ADIADO = "app:push-adiado";

/**
 * Botão para a pessoa ligar os lembretes no celular. No iPhone o push só
 * funciona com o app adicionado à Tela de Início (PWA).
 */
export function AtivarPush({ completo }: { /** Mostra sempre, mesmo se a pessoa dispensou no início. */ completo?: boolean } = {}) {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!completo && Number(localStorage.getItem(ADIADO)) > Date.now()) return setEstado("adiado");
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
  }, [completo]);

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

  function adiar() {
    localStorage.setItem(ADIADO, String(Date.now() + 14 * 864e5));
    setEstado("adiado");
  }

  if (estado === "carregando" || estado === "ativo" || estado === "adiado") return null;
  // Sem o que fazer aqui e agora: só interessa em Perfil
  if (!completo && (estado === "sem-suporte" || estado === "bloqueado")) return null;
  const detalhe = { desativado: null, "instalar-ios": "Compartilhar, Adicionar à Tela de Início", bloqueado: "Libere nas configurações do navegador", "sem-suporte": "Use o Chrome no Android ou o app instalado no iPhone" }[estado];
  return (
    <div className="toque">
      <span className="ladrilho"><Icone nome="lembretes" cheio /></span>
      <div>
        <strong>{{ desativado: "Ativar avisos", "instalar-ios": "Instalar no iPhone", bloqueado: "Avisos bloqueados", "sem-suporte": "Sem avisos neste navegador" }[estado]}</strong>
        {detalhe && <p className="text-[13.5px] leading-snug text-suave">{detalhe}</p>}
        {erro && <p role="alert" className="text-[13.5px] text-erro">{erro}</p>}
      </div>
      {!completo && <Acao onClick={adiar} icone="fechar" rotulo="Agora não" tom="suave" />}
      {estado === "desativado" && <Acao onClick={ativar} icone="salvar" rotulo="Ativar" />}
    </div>
  );
}
