"use client";

import { useState } from "react";
import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import { corEvento, iconeEvento } from "@/lib/evento-visual";
import { repetirEvento } from "./acoes";

export interface Anterior { id: string; nome: string; ano: number; dia: string; cor: string | null; icone: string | null }

/** Nome e data da próxima edição: troca o ano no nome e mantém o dia da semana. */
function proxima(a: Anterior) {
  const nome = a.nome.includes(String(a.ano)) ? a.nome.replace(String(a.ano), String(a.ano + 1)) : a.nome;
  return { nome, dia: new Date(Date.parse(`${a.dia}T12:00:00Z`) + 364 * 864e5).toISOString().slice(0, 10) };
}

/** Evento anual não começa do zero: escolhe o anterior e só confirma nome e data. */
export function Repetir({ anteriores, inicial }: { anteriores: Anterior[]; inicial?: string }) {
  const [id, setId] = useState(anteriores.find((a) => a.id === inicial)?.id ?? null);
  const [r, criar, criando] = useFormulario(repetirEvento);
  const a = anteriores.find((x) => x.id === id);
  const p = a && proxima(a);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl">Repetir um evento</h2>
      <div className="flex flex-wrap gap-2">
        {anteriores.map((x) => (
          <button key={x.id} type="button" data-espaco="evento" style={corEvento(x.cor)} className="escolha flex items-center gap-2 !bg-cor-leve aria-pressed:!bg-cor" aria-pressed={x.id === id} onClick={() => setId(x.id === id ? null : x.id)}>
            <Icone nome={iconeEvento(x.icone)} cheio />{x.nome}
          </button>
        ))}
      </div>
      {a && p && (
        <form key={a.id} onSubmit={criar} className="superficie flex flex-wrap items-center gap-2 rounded-2xl p-5">
          <input type="hidden" name="evento_id" value={a.id} />
          <input name="nome" required minLength={3} defaultValue={p.nome} aria-label="Nome" className="campo min-w-0 flex-1 basis-60" />
          <input type="date" name="dia" required defaultValue={p.dia} aria-label="Primeiro dia" className="campo" />
          <Acao disabled={criando} icone="repetir" rotulo="Criar nova edição" />
          {r?.erro && <p className="text-erro" role="alert">{r.erro}</p>}
        </form>
      )}
    </section>
  );
}
