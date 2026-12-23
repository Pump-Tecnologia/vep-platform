"use client";

import { useFormulario } from "@/components/usar-formulario";
import { botao, campo } from "@/components/ui";
import { salvarRede } from "./acoes";

export interface RedeForm { id: string; igrejaId: string; nome: string; publico: string | null; responsavel: string | null }

export function FormRede({ rede, igrejas, pais }: { rede?: RedeForm; igrejas?: { id: string; nome: string }[]; pais?: { id: string; nome: string; igreja_id: string }[] }) {
  const [estado, acao, salvando] = useFormulario(salvarRede, !rede);
  return (
    <form onSubmit={acao} className="grid gap-2 py-2 sm:grid-cols-2">
      {rede ? (
        <>
          <input type="hidden" name="id" value={rede.id} />
          <input type="hidden" name="igreja" value={rede.igrejaId} />
        </>
      ) : (
        <>
          <select name="igreja" className={campo} aria-label="Igreja">
            {igrejas?.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
          </select>
          <select name="pai" className={campo} aria-label="Fica dentro de" defaultValue="">
            <option value="">É uma rede</option>
            {pais?.map((p) => <option key={p.id} value={p.id}>Supervisão dentro de {p.nome}</option>)}
          </select>
        </>
      )}
      <input name="nome" required minLength={2} defaultValue={rede?.nome} placeholder="Nome" className={campo} aria-label="Nome" />
      <input name="publico" defaultValue={rede?.publico ?? ""} placeholder="Público (ex.: jovens)" className={campo} aria-label="Público" />
      <input name="responsavel" defaultValue={rede?.responsavel ?? ""} placeholder="Responsável: telefone ou nome completo" className={`${campo} sm:col-span-2`} aria-label="Responsável" />
      <p className="text-xs text-slate-500 sm:col-span-2">O responsável passa a ver no painel esta rede e tudo que fica dentro dela.</p>
      {estado?.erro && <p className="text-sm text-red-700 sm:col-span-2">{estado.erro}</p>}
      {estado?.ok && <p className="text-sm text-emerald-700 sm:col-span-2">Salvo.</p>}
      <button disabled={salvando} className={`${botao} justify-self-start`}>{salvando ? "Salvando…" : "Salvar"}</button>
    </form>
  );
}
