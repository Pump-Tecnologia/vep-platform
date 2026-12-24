"use client";

import { useRef } from "react";
import { Acao, AcaoAbre } from "@/components/acao";
import { Icone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import { cancelarEncontro, confirmarPresenca, type Resultado } from "./acoes";

/** "Eu vou" do integrante. Tocar de novo desfaz. */
export function EuVou({ encontroId, vai }: { encontroId: string; vai: boolean }) {
  const [r, enviar, enviando] = useFormulario<Resultado | null>(confirmarPresenca);
  return (
    <form onSubmit={enviar} className="flex flex-1">
      <input type="hidden" name="encontroId" value={encontroId} /><input type="hidden" name="vai" value={vai ? "0" : "1"} />
      <button className="pilula" aria-pressed={vai} disabled={enviando}><span>{r?.erro ?? "Eu vou"}</span><span className={vai ? "" : "!bg-superficie !text-tinta"}><Icone nome={vai ? "salvar" : "mais"} /></span></button>
    </form>
  );
}

/** Não vai ter encontro: pede o motivo antes. */
export function CancelarEncontro({ encontroId, painel }: { encontroId: string; painel?: boolean }) {
  const folha = useRef<HTMLDialogElement>(null);
  const [r, enviar, enviando] = useFormulario<Resultado | null>(async (e, fd) => {
    const saida = await cancelarEncontro(e, fd);
    if (saida?.ok) folha.current?.close();
    return saida;
  }, true);
  if (painel)
    return (
      <details>
        <AcaoAbre icone="cancelar" rotulo="Não vai ter" />
        <form onSubmit={enviar} className="mt-2 flex gap-2">
          <input type="hidden" name="encontroId" value={encontroId} />
          <input name="motivo" required minLength={3} maxLength={300} placeholder="Motivo" className="campo" />
          <Acao disabled={enviando} icone="cancelar" rotulo="Desmarcar o encontro" />
        </form>
        {r?.erro && <p role="alert" className="mt-1 text-erro">{r.erro}</p>}
      </details>
    );
  return (
    <>
      <button type="button" className="redondo claro" aria-label="Não vai ter encontro" onClick={() => folha.current?.showModal()}><Icone nome="fechar" /></button>
      <dialog ref={folha} className="folha" onClick={(e) => e.target === e.currentTarget && folha.current?.close()}>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          <h2 className="px-1 text-xl font-semibold">Por que não vai ter?</h2>
          <input type="hidden" name="encontroId" value={encontroId} />
          <textarea name="motivo" required minLength={3} maxLength={300} rows={3} aria-label="Motivo" className="campo w-full" />
          {r?.erro && <p role="alert" className="px-1 text-erro">{r.erro}</p>}
          <button className="pilula preta" disabled={enviando}><span>Desmarcar</span><span><Icone nome="ir" /></span></button>
        </form>
      </dialog>
    </>
  );
}
