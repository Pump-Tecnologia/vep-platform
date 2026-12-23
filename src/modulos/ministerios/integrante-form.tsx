"use client";

import { useState } from "react";
import { Acao } from "@/components/acao";
import { Icone, type NomeIcone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import type { Integrante, Papel } from "@/lib/ministerios/integrantes";
import { salvarIntegrante } from "./acoes";

const PAPEIS: [Papel, string, NomeIcone][] = [["lider", "Líder", "lider"], ["auxiliar", "Auxiliar", "auxiliar"], ["membro", "Integrante", "perfil"]];
const STATUS = [["ativo", "Ativo"], ["em_teste", "Em teste"], ["afastado", "Afastado"], ["saiu", "Saiu"]] as const;

/** Papel, situação e o que a pessoa sabe fazer naquele ministério. */
export function IntegranteForm({ i, funcoes }: { i: Integrante; funcoes: { id: string; nome: string }[] }) {
  const [r, salvar, salvando] = useFormulario(salvarIntegrante);
  const [papel, setPapel] = useState(i.papel);
  const [status, setStatus] = useState(i.status);
  const [sabe, setSabe] = useState(() => new Set(i.funcoes.map((f) => f.id)));
  const alterna = (id: string) => setSabe((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  return (
    <form onSubmit={salvar} className="flex flex-col gap-3">
      <input type="hidden" name="ministerioId" value={i.ministerioId} />
      <input type="hidden" name="pessoaId" value={i.pessoaId} />
      <input type="hidden" name="funcao" value={papel} />
      <input type="hidden" name="status" value={status} />
      {[...sabe].map((id) => <input key={id} type="hidden" name="funcoes" value={id} />)}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Papel">
        {PAPEIS.map(([v, nome, icone]) => <button key={v} type="button" className="escolha flex items-center gap-2" aria-pressed={papel === v} onClick={() => setPapel(v)}><Icone nome={icone} cheio />{nome}</button>)}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Situação">
        {STATUS.map(([v, nome]) => <button key={v} type="button" className="escolha" aria-pressed={status === v} onClick={() => setStatus(v)}>{nome}</button>)}
      </div>
      {funcoes.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="O que sabe fazer">
          {funcoes.map((f) => <button key={f.id} type="button" className="escolha" aria-pressed={sabe.has(f.id)} onClick={() => alterna(f.id)}>{f.nome}</button>)}
        </div>
      )}
      <textarea name="observacoes" rows={2} maxLength={1000} defaultValue={i.observacoes ?? ""} placeholder="Anotações da liderança" aria-label="Anotações da liderança" className="campo" />
      <div className="flex items-center gap-3">
        <Acao disabled={salvando} icone="salvar" rotulo="Salvar" />
        {r && <p role="status" className={r.ok ? "text-ok" : "text-erro"}>{r.ok ? "Salvo" : r.erro}</p>}
      </div>
    </form>
  );
}
