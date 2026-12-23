"use client";

import { useState } from "react";
import { Acao } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { Icone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import { apagarItem, salvarProgramacao } from "./acoes";

export interface ItemProgramacao { id: string; dia: string; hora: string; ate: string | null; titulo: string; descricao: string | null; local: string | null; conduz: string | null; tipo: "programacao" | "refeicao" | "transporte"; so_equipe: boolean }

const TIPOS = [["programacao", "Programação", "programacao"], ["refeicao", "Refeição", "refeicao"], ["transporte", "Transporte", "onibus"]] as const;

/** Cronograma por dia. Tocar no lápis edita no lugar. */
export function Programacao({ eventoId, dias, itens, edita }: { eventoId: string; dias: { dia: string; nome: string }[]; itens: ItemProgramacao[]; edita: boolean }) {
  // id do item em edição, ou o dia onde está criando um novo
  const [aberto, abrir] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-8">
      {dias.map(({ dia, nome }) => {
        const doDia = itens.filter((i) => i.dia === dia);
        return (
          <section key={dia} aria-label={nome}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-xl first-letter:uppercase">{nome}</h2>
              {edita && <Acao type="button" onClick={() => abrir(aberto === dia ? null : dia)} icone={aberto === dia ? "fechar" : "mais"} rotulo={aberto === dia ? "Fechar" : "Novo horário"} tom="suave" />}
            </div>
            {aberto === dia && <Form eventoId={eventoId} dia={dia} dias={dias} fechar={() => abrir(null)} />}
            <ul className="programacao">
              {doDia.map((i) =>
                aberto === i.id ? (
                  <li key={i.id} className="!block"><Form eventoId={eventoId} dia={dia} dias={dias} item={i} fechar={() => abrir(null)} /></li>
                ) : (
                  <li key={i.id} data-tipo={i.tipo}>
                    <time>{i.hora}</time>
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-lg font-semibold">
                        {i.tipo !== "programacao" && <Icone nome={i.tipo === "refeicao" ? "refeicao" : "onibus"} cheio className="h-5 w-5 text-cor" />}
                        {i.titulo}
                        {i.so_equipe && <span data-dica="Só a equipe vê"><Icone nome="equipeSo" className="h-4 w-4 text-suave" /></span>}
                      </p>
                      <p className="text-suave">{[i.conduz, i.local, i.ate && `até ${i.ate}`].filter(Boolean).join(", ")}</p>
                      {i.descricao && <p className="whitespace-pre-line">{i.descricao}</p>}
                    </div>
                    {edita && <Acao type="button" onClick={() => abrir(i.id)} icone="editar" rotulo={`Editar ${i.titulo}`} tom="suave" />}
                  </li>
                ),
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Form({ eventoId, dia, dias, item, fechar }: { eventoId: string; dia: string; dias: { dia: string; nome: string }[]; item?: ItemProgramacao; fechar: () => void }) {
  const [r, salvar, salvando] = useFormulario(async (e: Awaited<ReturnType<typeof salvarProgramacao>>, fd: FormData) => {
    const x = await salvarProgramacao(e, fd);
    if (x?.ok && item) fechar();
    return x;
  }, !item);
  const [tipo, setTipo] = useState<ItemProgramacao["tipo"]>(item?.tipo ?? "programacao");
  return (
    <div className={item ? "campos-tingidos" : "superficie mb-2 rounded-2xl p-5"}>
      <form onSubmit={salvar} className="flex flex-col gap-2">
        <input type="hidden" name="evento_id" value={eventoId} />
        <input type="hidden" name="tipo" value={tipo} />
        {item && <input type="hidden" name="id" value={item.id} />}
        <div className="flex flex-wrap gap-2">
          {TIPOS.map(([v, nome, icone]) => <button key={v} type="button" className="escolha flex items-center gap-2" aria-pressed={tipo === v} onClick={() => setTipo(v)}><Icone nome={icone} />{nome}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select name="dia" defaultValue={dia} aria-label="Dia" className="campo col-span-2">{dias.map((d) => <option key={d.dia} value={d.dia}>{d.nome}</option>)}</select>
          <input type="time" name="hora" required defaultValue={item?.hora} aria-label="Começa" className="campo" />
          <input type="time" name="ate" defaultValue={item?.ate ?? ""} aria-label="Termina" className="campo" />
          <input name="titulo" required minLength={2} defaultValue={item?.titulo} placeholder="O que acontece" aria-label="Título" className="campo col-span-2 sm:col-span-4" />
          <input name="conduz" defaultValue={item?.conduz ?? ""} placeholder="Quem conduz" aria-label="Quem conduz" className="campo col-span-2" />
          <input name="local" defaultValue={item?.local ?? ""} placeholder="Onde" aria-label="Onde" className="campo col-span-2" />
          <textarea name="descricao" rows={2} defaultValue={item?.descricao ?? ""} placeholder="Detalhe" aria-label="Detalhe" className="campo col-span-2 sm:col-span-4" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Acao disabled={salvando} icone="salvar" rotulo="Salvar" />
          {item && <Acao type="button" onClick={fechar} icone="fechar" rotulo="Fechar" tom="suave" />}
          <label className="flex items-center gap-2"><input type="checkbox" name="so_equipe" value="1" defaultChecked={item?.so_equipe} /> Só equipe</label>
          {r?.erro && <p className="text-erro" role="alert">{r.erro}</p>}
        </div>
      </form>
      {item && (
        <form action={apagarItem} className="mt-2">
          <input type="hidden" name="tabela" value="evento_programacao" /><input type="hidden" name="id" value={item.id} /><input type="hidden" name="evento_id" value={eventoId} />
          <AcaoSegura icone="remover" rotulo="Apagar" tom="perigo" />
        </form>
      )}
    </div>
  );
}
