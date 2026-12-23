"use client";

import { useState } from "react";
import type { Hospede, Quarto } from "@/lib/quartos";

/** Tela funcional (sem acabamento): cadastro, distribuição automática e ajuste manual. */

type Ocupacao = { quartos: (Quarto & { ocupantes: Hospede[] })[]; sem_quarto: Hospede[] };
type Plano = {
  alocacoes: { inscricao_id: string; nome: string; quarto: string }[];
  nao_alocados: { inscricao_id: string; nome: string; motivo: string }[];
  aplicado: boolean;
  erros?: { inscricao_id: string; erro: string }[];
};
type Linha = { id?: string; nome: string; capacidade: number; sexo: "M" | "F" | null; bloco: string; reservado_equipe: boolean };

const campo = "rounded-lg border border-slate-300 px-2 py-1.5 text-sm";
const botao = "rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40";
const secundario = "rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-40";
const SEXO = { M: "Masc.", F: "Fem." } as const;

export function QuartosApp({ eventoId, inicial }: { eventoId: string; inicial: Ocupacao }) {
  const url = `/api/painel/eventos/${eventoId}/quartos`;
  const [dados, setDados] = useState(inicial);
  const [editando, setEditando] = useState(inicial.quartos.length === 0);
  const [linhas, setLinhas] = useState<Linha[]>(() => paraLinhas(inicial));
  const [plano, setPlano] = useState<Plano | null>(null);
  const [pendentes, setPendentes] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function chamar<T>(metodo: string, caminho: string, corpo?: object): Promise<T | null> {
    setOcupado(true);
    setMsg(null);
    const res = await fetch(url + caminho, {
      method: metodo,
      headers: { "Content-Type": "application/json" },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const data = await res.json().catch(() => null);
    setOcupado(false);
    if (!res.ok && res.status !== 207) {
      setMsg(data?.error ?? "Falhou.");
      return null;
    }
    return data as T;
  }

  async function recarregar() {
    const d = await chamar<Ocupacao>("GET", "");
    if (d) {
      setDados(d);
      setLinhas(paraLinhas(d));
    }
  }

  async function salvar() {
    const d = await chamar<Ocupacao>("PUT", "", {
      quartos: linhas.map((l) => ({ ...l, bloco: l.bloco || null })),
    });
    if (d) {
      setDados(d);
      setLinhas(paraLinhas(d));
      setEditando(false);
    }
  }

  async function distribuir(aplicar: boolean) {
    const p = await chamar<Plano>("POST", "/distribuir", { aplicar, incluir_pendentes: pendentes });
    if (!p) return;
    setPlano(p);
    if (aplicar) await recarregar();
  }

  async function mover(inscricao_id: string, quarto_id: string | null) {
    const r = await chamar<{ erros: { erro: string }[] }>("PATCH", "/alocacoes", { alocacoes: [{ inscricao_id, quarto_id }] });
    if (r?.erros.length) setMsg(r.erros[0].erro);
    await recarregar();
  }

  const vagas = dados.quartos.reduce((s, q) => s + q.capacidade, 0);
  const ocupadas = dados.quartos.reduce((s, q) => s + q.ocupantes.length, 0);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-slate-600">
        {dados.quartos.length} quartos · {ocupadas}/{vagas} vagas ocupadas · {dados.sem_quarto.length} pessoa(s) sem quarto
      </p>

      {editando ? (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Cadastro de quartos</h2>
          {linhas.map((l, k) => (
            <div key={l.id ?? `n${k}`} className="flex flex-wrap items-center gap-2">
              <input className={campo} placeholder="Nome" value={l.nome} onChange={(e) => atualizar(k, { nome: e.target.value })} />
              <input className={`${campo} w-20`} type="number" min={1} value={l.capacidade} onChange={(e) => atualizar(k, { capacidade: Number(e.target.value) })} />
              <select
                className={campo}
                value={l.sexo ?? ""}
                onChange={(e) => atualizar(k, { sexo: (e.target.value || null) as Linha["sexo"] })}
              >
                <option value="">Misto/família</option>
                <option value="F">Feminino</option>
                <option value="M">Masculino</option>
              </select>
              <input className={campo} placeholder="Bloco/ala" value={l.bloco} onChange={(e) => atualizar(k, { bloco: e.target.value })} />
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" checked={l.reservado_equipe} onChange={(e) => atualizar(k, { reservado_equipe: e.target.checked })} />
                Equipe
              </label>
              <button className="text-xs text-red-700 underline" onClick={() => setLinhas(linhas.filter((_, i) => i !== k))}>
                remover
              </button>
            </div>
          ))}
          <div className="flex gap-2">
            <button
              className={secundario}
              onClick={() => setLinhas([...linhas, { nome: `Quarto ${linhas.length + 1}`, capacidade: 4, sexo: null, bloco: "", reservado_equipe: false }])}
            >
              + Quarto
            </button>
            <button className={botao} disabled={ocupado} onClick={salvar}>
              Salvar quartos
            </button>
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button className={secundario} onClick={() => setEditando(true)}>
            Editar quartos
          </button>
          <button className={secundario} disabled={ocupado} onClick={() => distribuir(false)}>
            Simular distribuição
          </button>
          <button className={botao} disabled={ocupado || !plano || plano.aplicado} onClick={() => distribuir(true)}>
            Aplicar distribuição
          </button>
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={pendentes} onChange={(e) => setPendentes(e.target.checked)} />
            incluir pagamentos pendentes
          </label>
        </div>
      )}
      {msg && <p className="text-sm text-red-700">{msg}</p>}

      {plano && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
          <p className="font-semibold">
            {plano.aplicado ? "Aplicado" : "Simulação"}: {plano.alocacoes.length} alocada(s), {plano.nao_alocados.length} sem vaga
          </p>
          {plano.nao_alocados.map((n) => (
            <p key={n.inscricao_id} className="text-amber-800">
              {n.nome}: {n.motivo}
            </p>
          ))}
          {plano.erros?.map((e) => (
            <p key={e.inscricao_id} className="text-red-700">
              {e.erro}
            </p>
          ))}
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        {dados.quartos.map((q) => (
          <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <p className="font-semibold">
              {q.nome} · {q.ocupantes.length}/{q.capacidade} · {q.sexo ? SEXO[q.sexo] : "Misto"}
              {q.bloco && ` · ${q.bloco}`}
              {q.reservado_equipe && " · equipe"}
            </p>
            <ul>
              {q.ocupantes.map((o) => (
                <li key={o.inscricao_id} className="flex justify-between gap-2">
                  <span>
                    {o.nome} {o.idade != null && <span className="text-slate-500">({o.idade})</span>}
                  </span>
                  <button className="text-xs underline" onClick={() => mover(o.inscricao_id, null)}>
                    tirar
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {dados.sem_quarto.length > 0 && (
        <section className="flex flex-col gap-1 text-sm">
          <h2 className="font-semibold">Sem quarto</h2>
          {dados.sem_quarto.map((h) => (
            <div key={h.inscricao_id} className="flex flex-wrap items-center gap-2">
              <span>
                {h.nome} · {h.sexo ? SEXO[h.sexo] : "sexo?"} · {h.idade ?? "?"} anos{h.status === "pendente" && " · pendente"}
              </span>
              <select className={campo} value="" onChange={(e) => e.target.value && mover(h.inscricao_id, e.target.value)}>
                <option value="">Colocar em…</option>
                {dados.quartos
                  .filter((q) => q.ocupantes.length < q.capacidade && (!q.sexo || q.sexo === h.sexo))
                  .map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.nome} ({q.capacidade - q.ocupantes.length} vaga(s))
                    </option>
                  ))}
              </select>
            </div>
          ))}
        </section>
      )}
    </div>
  );

  function atualizar(k: number, patch: Partial<Linha>) {
    setLinhas(linhas.map((l, i) => (i === k ? { ...l, ...patch } : l)));
  }
}

function paraLinhas(d: Ocupacao): Linha[] {
  return d.quartos.map((q) => ({
    id: q.id,
    nome: q.nome,
    capacidade: q.capacidade,
    sexo: q.sexo,
    bloco: q.bloco ?? "",
    reservado_equipe: q.reservado_equipe,
  }));
}
