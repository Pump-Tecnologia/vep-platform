"use client";

import { Acao, AcaoAbre } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { Icone, type NomeIcone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import { linkWhats } from "@/lib/format";
import { apagarItem, salvarInformacao } from "./acoes";

export type TipoInfo = "util" | "levar" | "regra" | "contato" | "arquivo";
export interface Info { id: string; tipo: TipoInfo; titulo: string; texto: string | null; telefone: string | null; url: string | null; so_equipe: boolean }

const TIPOS: Record<TipoInfo, { nome: string; novo: string; icone: NomeIcone }> = {
  util: { nome: "Infos úteis", novo: "Nova info", icone: "informacoes" },
  levar: { nome: "O que levar", novo: "Novo item", icone: "mochila" },
  regra: { nome: "Regras", novo: "Nova regra", icone: "regra" },
  contato: { nome: "Contatos", novo: "Novo contato", icone: "telefone" },
  arquivo: { nome: "Arquivos", novo: "Novo arquivo", icone: "arquivo" },
};

/** O que a galera precisa saber. Marcado como só da equipe, não aparece no app. */
export function Informacoes({ eventoId, tipo, itens, edita }: { eventoId: string; tipo: TipoInfo; itens: Info[]; edita: boolean }) {
  const t = TIPOS[tipo];
  if (!edita && !itens.length) return null;
  return (
    <section className="lado">
      <h2>{t.nome}</h2>
      <ul className="linhas">
        {itens.map((i) => (
          <li key={i.id}>
            <Icone nome={i.so_equipe ? "equipeSo" : t.icone} className="h-5 w-5 text-cor" />
            <span className="min-w-0 flex-1">
              {i.url ? <a href={i.url} target="_blank" rel="noreferrer" className="block truncate font-medium hover:text-cor">{i.titulo}</a> : <span className="block font-medium">{i.titulo}</span>}
              {i.texto && <span className="block whitespace-pre-line text-sm text-suave">{i.texto}</span>}
            </span>
            {i.telefone && <Acao href={linkWhats(i.telefone)} externo icone="whatsapp" rotulo={`Chamar ${i.titulo}`} tom="suave" />}
            {edita && (
              <form action={apagarItem}>
                <input type="hidden" name="tabela" value="evento_informacoes" /><input type="hidden" name="id" value={i.id} /><input type="hidden" name="evento_id" value={eventoId} />
                <AcaoSegura icone="remover" rotulo="Apagar" tom="perigo" />
              </form>
            )}
          </li>
        ))}
      </ul>
      {edita && <Nova eventoId={eventoId} tipo={tipo} rotulo={t.novo} />}
    </section>
  );
}

function Nova({ eventoId, tipo, rotulo }: { eventoId: string; tipo: TipoInfo; rotulo: string }) {
  const [r, salvar, salvando] = useFormulario(salvarInformacao, true);
  return (
    <details className="lado-abre">
      <AcaoAbre icone="mais" rotulo={rotulo} />
      <form onSubmit={salvar} className="mt-3 flex flex-col gap-2">
        <input type="hidden" name="evento_id" value={eventoId} />
        <input type="hidden" name="tipo" value={tipo} />
        <input name="titulo" required minLength={2} placeholder="Nome" aria-label="Nome" className="campo" />
        {tipo === "arquivo" && <input name="url" type="url" required placeholder="Link (https://)" aria-label="Link" className="campo" />}
        {tipo === "contato" && <input name="telefone" inputMode="tel" required placeholder="WhatsApp com DDD" aria-label="WhatsApp" className="campo" />}
        {tipo !== "arquivo" && <input name="texto" placeholder="Detalhe" aria-label="Detalhe" className="campo" />}
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="so_equipe" value="1" defaultChecked={tipo === "arquivo"} /> Só equipe</label>
          <Acao disabled={salvando} icone="salvar" rotulo="Salvar" />
        </div>
        {r?.erro && <p className="text-sm text-erro" role="alert">{r.erro}</p>}
      </form>
    </details>
  );
}
