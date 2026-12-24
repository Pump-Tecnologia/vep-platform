"use client";

import { useRef } from "react";
import { Icone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";

type Resultado = { ok: boolean; erro?: string } | null;

/** Vou ou não vou, em dois toques. Não ir abre o motivo, que é obrigatório: a liderança precisa dele pra achar outra pessoa. */
export function Responder({ acao, id, resposta, largo }: { acao: (e: Resultado, fd: FormData) => Promise<Resultado>; id: string; resposta?: boolean | null; /** Botão com o estado escrito, pra tela do próprio compromisso. */ largo?: boolean }) {
  const folha = useRef<HTMLDialogElement>(null);
  const [r, enviar, enviando] = useFormulario<Resultado>(async (e, fd) => {
    const saida = await acao(e, fd);
    if (saida?.ok) folha.current?.close();
    return saida;
  });
  return (
    <div className={`responder ${largo ? "responder-largo" : ""}`}>
      <button type="button" className={`redondo ${resposta === false ? "" : "claro"}`} aria-label="Não posso" aria-pressed={resposta === false} disabled={enviando} onClick={() => folha.current?.showModal()}><Icone nome="fechar" /></button>
      <form onSubmit={enviar}>
        <input type="hidden" name="id" value={id} /><input type="hidden" name="vai" value="1" />
        {largo
          ? <button className={`pilula ${resposta === false ? "apagada" : ""}`} disabled={enviando || !!resposta}><span>{resposta ? "Confirmado" : "Confirmar"}</span><Icone nome="salvar" /></button>
          : <button className={`redondo ${resposta === false ? "claro" : ""}`} aria-label="Confirmar" aria-pressed={!!resposta} disabled={enviando || !!resposta}><Icone nome="salvar" /></button>}
      </form>
      <dialog ref={folha} className="folha" onClick={(e) => e.target === e.currentTarget && folha.current?.close()}>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          <h2 className="px-1 text-xl font-semibold">Por que não pode?</h2>
          <input type="hidden" name="id" value={id} /><input type="hidden" name="vai" value="0" />
          <textarea name="motivo" required minLength={3} maxLength={300} rows={3} aria-label="Motivo" className="campo w-full" />
          {r?.erro && <p role="alert" className="px-1 text-erro">{r.erro}</p>}
          <button className="pilula preta" disabled={enviando}><span>Enviar</span><span><Icone nome="ir" /></span></button>
        </form>
      </dialog>
    </div>
  );
}
