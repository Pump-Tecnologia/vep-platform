"use client";

import { useOptimistic, useTransition } from "react";
import { Acao, AcaoAbre } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { Icone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import { apagarTarefa, criarTarefa, marcarTarefa } from "./acoes";

export interface Tarefa { id: string; titulo: string; prazo: string | null; feita: boolean; responsavel: string | null }

const dia = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Lista de tarefas: um toque marca. A atrasada fica em vermelho e as feitas descem. */
export function ListaTarefas({ tarefas, alvo, hoje, edita }: { tarefas: Tarefa[]; alvo: { evento_id: string } | { ministerio_id: string }; hoje: string; edita: boolean }) {
  const [vista, marcar] = useOptimistic(tarefas, (l, id: string) => l.map((t) => (t.id === id ? { ...t, feita: !t.feita } : t)));
  const [, iniciar] = useTransition();
  const [r, criar, criando] = useFormulario(criarTarefa, true);
  const feitas = vista.filter((t) => t.feita).length;
  return (
    <section className="lado">
      <h2>Tarefas{vista.length > 0 && <span>{feitas}/{vista.length}</span>}</h2>
      <ul className="flex flex-col gap-1">
        {[...vista].sort((a, b) => Number(a.feita) - Number(b.feita)).map((t) => (
          <li key={t.id} className="tarefa" data-feita={t.feita || undefined}>
            <button type="button" role="checkbox" aria-checked={t.feita} disabled={!edita} onClick={() => iniciar(async () => { marcar(t.id); await marcarTarefa(t.id, !t.feita); })}>
              <Icone nome={t.feita ? "caixaFeita" : "caixaVazia"} cheio={t.feita} className="h-6 w-6 text-cor" />
              <span className="min-w-0">
                <span className="tarefa-nome">{t.titulo}</span>
                {(t.prazo || t.responsavel) && !t.feita && (
                  <span className={`block text-sm ${t.prazo && t.prazo < hoje ? "text-erro" : "text-suave"}`}>{[t.prazo && dia(t.prazo), t.responsavel].filter(Boolean).join(", ")}</span>
                )}
              </span>
            </button>
            {edita && <form action={apagarTarefa}><input type="hidden" name="id" value={t.id} /><AcaoSegura icone="remover" rotulo="Apagar" tom="perigo" /></form>}
          </li>
        ))}
      </ul>
      {edita && (
        <details className="lado-abre">
          <AcaoAbre icone="mais" rotulo="Nova tarefa" />
          <form onSubmit={criar} className="mt-3 flex flex-col gap-2">
            {Object.entries(alvo).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <input name="titulo" required minLength={2} placeholder="O que falta fazer" aria-label="Tarefa" className="campo" />
            <input name="responsavel" placeholder="Quem faz (nome ou telefone)" aria-label="Responsável" className="campo" />
            <div className="flex gap-2">
              <input type="date" name="prazo" aria-label="Prazo" className="campo min-w-0 flex-1" />
              <Acao disabled={criando} icone="salvar" rotulo="Criar tarefa" />
            </div>
            {r?.erro && <p className="text-sm text-erro" role="alert">{r.erro}</p>}
          </form>
        </details>
      )}
    </section>
  );
}
