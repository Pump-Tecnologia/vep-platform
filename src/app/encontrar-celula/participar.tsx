"use client";

import { Acao } from "@/components/acao";
import { useActionState, useState } from "react";
import { queroParticipar, type Estado } from "./acoes";

export function Participar({ celulaId }: { celulaId: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, pendente] = useActionState<Estado, FormData>(queroParticipar, null);
  if (estado?.ok) return <p className="text-sm text-ok">O líder vai te chamar no WhatsApp</p>;
  if (!aberto)
    return (
      <Acao onClick={() => setAberto(true)} icone="consolidacao" rotulo="Quero participar" className="!absolute right-4 top-4" />
    );
  return (
    <form action={acao} className="mt-3 flex flex-col gap-2">
      <input type="hidden" name="celulaId" value={celulaId} />
      <div className="flex gap-2">
        <input name="nome" required minLength={2} placeholder="Seu nome" className="campo flex-1" />
        <input name="telefone" required inputMode="tel" placeholder="WhatsApp" className="campo w-36" />
      </div>
      {estado?.erro && <p className="text-erro">{estado.erro}</p>}
      <Acao disabled={pendente} icone="enviar" rotulo="Enviar" />
    </form>
  );
}
