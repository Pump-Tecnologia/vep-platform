"use client";

import { useState } from "react";
import { Acao } from "@/components/acao";
import { useFormulario } from "@/components/usar-formulario";
import { campo } from "@/components/ui";
import { CampoIdentidade } from "@/modulos/identidade/campo";
import { salvarRede } from "./acoes";

export interface RedeForm { id: string; igrejaId: string; nome: string; publico: string | null; responsavel: string | null; /** Só a rede (topo) tem identidade; supervisão e célula usam a dela. */ topo: boolean; cor: string | null; capa_url: string | null }

export function FormRede({ rede, igrejas, pais }: { rede?: RedeForm; igrejas?: { id: string; nome: string }[]; pais?: { id: string; nome: string; igreja_id: string }[] }) {
  const [estado, acao, salvando] = useFormulario(salvarRede, !rede);
  const [pai, setPai] = useState("");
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
          <select name="pai" className={campo} aria-label="Fica dentro de" value={pai} onChange={(e) => setPai(e.target.value)}>
            <option value="">É uma rede</option>
            {pais?.map((p) => <option key={p.id} value={p.id}>Supervisão dentro de {p.nome}</option>)}
          </select>
        </>
      )}
      <input name="nome" required minLength={2} defaultValue={rede?.nome} placeholder="Nome" className={campo} aria-label="Nome" />
      <input name="publico" defaultValue={rede?.publico ?? ""} placeholder="Público (ex.: jovens)" className={campo} aria-label="Público" />
      <input name="responsavel" defaultValue={rede?.responsavel ?? ""} placeholder="Responsável: telefone ou nome completo" className={`${campo} sm:col-span-2`} aria-label="Responsável" />
      {(rede ? rede.topo : !pai) && <div className="py-2 sm:col-span-2"><CampoIdentidade cor={rede?.cor ?? null} imagem={rede?.capa_url ?? null} /></div>}
      {estado?.erro && <p className="text-sm text-erro sm:col-span-2">{estado.erro}</p>}
      {estado?.ok && <p className="text-sm text-ok sm:col-span-2">Salvo.</p>}
      <Acao disabled={salvando} icone="salvar" rotulo="Salvar" />
    </form>
  );
}
