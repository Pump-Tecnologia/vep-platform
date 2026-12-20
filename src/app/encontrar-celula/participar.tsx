"use client";

import { useActionState, useState } from "react";
import { queroParticipar, type Estado } from "./acoes";

export function Participar({ celulaId }: { celulaId: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, pendente] = useActionState<Estado, FormData>(queroParticipar, null);
  if (estado?.ok) return <p className="text-sm text-emerald-700">Pronto! O líder vai te chamar no WhatsApp. 🙌</p>;
  if (!aberto)
    return (
      <button onClick={() => setAberto(true)} className="self-start rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-white">
        Quero participar
      </button>
    );
  return (
    <form action={acao} className="flex flex-col gap-2 text-sm">
      <input type="hidden" name="celulaId" value={celulaId} />
      <div className="flex gap-2">
        <input name="nome" required minLength={2} placeholder="Seu nome" className="flex-1 rounded-lg border border-slate-300 p-2" />
        <input name="telefone" required inputMode="tel" placeholder="WhatsApp" className="w-36 rounded-lg border border-slate-300 p-2" />
      </div>
      {estado?.erro && <p className="text-red-700">{estado.erro}</p>}
      <button disabled={pendente} className="self-start rounded-lg bg-slate-900 px-3 py-1.5 text-white disabled:opacity-60">
        {pendente ? "Enviando…" : "Enviar"}
      </button>
    </form>
  );
}
