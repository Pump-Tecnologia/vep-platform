"use client";

import { useState } from "react";
import { AcaoSegura } from "@/components/acao-segura";
import { useFormulario } from "@/components/usar-formulario";
import { enviarComunicado } from "./acoes-painel";

export type Publico = { id: string; nome: string; n: number };

export function Escrever({ alvo, alvoId, publicos }: { alvo: "evento" | "ministerio"; alvoId: string; publicos: Publico[] }) {
  const [r, enviar, enviando] = useFormulario(enviarComunicado, true);
  const [publico, setPublico] = useState(publicos[0].id);
  const escolhido = publicos.find((p) => p.id === publico)!;
  return (
    <form onSubmit={enviar} className="superficie flex flex-col gap-3 rounded-2xl p-5">
      <input type="hidden" name="alvo" value={alvo} />
      <input type="hidden" name="alvo_id" value={alvoId} />
      <input type="hidden" name="publico" value={publico} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Pra quem">
        {publicos.map((p) => (
          <button key={p.id} type="button" className="escolha" aria-pressed={p.id === publico} onClick={() => setPublico(p.id)}>{p.nome} <small className="opacity-75">{p.n}</small></button>
        ))}
      </div>
      <input name="titulo" required minLength={3} maxLength={80} placeholder="Título" aria-label="Título" className="campo text-lg font-semibold" />
      <textarea name="texto" required minLength={3} maxLength={1000} rows={4} placeholder="Mensagem" aria-label="Mensagem" className="campo" />
      <div className="flex items-center gap-3">
        <AcaoSegura disabled={enviando || !escolhido.n} icone="enviar" rotulo={`Enviar pra ${escolhido.n}`} tom="cheio" />
        {r && <p role="status" className={r.ok ? "text-ok" : "text-erro"}>{r.aviso ?? r.erro}</p>}
      </div>
    </form>
  );
}
