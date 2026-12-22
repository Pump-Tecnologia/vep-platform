"use client";

import { useState, useTransition } from "react";
import { enviarRelatorio } from "./acoes";

type Pessoa = { id: string; nome: string; frequentador: boolean };
type Visitante = { nome: string; telefone: string };

/** Relatório em menos de 1 minuto: toca em quem veio, adiciona visitantes, envia. */
export function FormRelatorio({ encontroId, pessoas, ambiente }: { encontroId: string; pessoas: Pessoa[]; ambiente: "app" | "painel" }) {
  const [presentes, setPresentes] = useState<Set<string>>(new Set());
  const [visitantes, setVisitantes] = useState<Visitante[]>([]);
  const [decisoes, setDecisoes] = useState(0);
  const [oferta, setOferta] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const alternar = (id: string) =>
    setPresentes((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  function enviar() {
    setErro(null);
    const ofertaCentavos = oferta.trim() ? Math.round(Number(oferta.replace(/\./g, "").replace(",", ".")) * 100) : null;
    if (ofertaCentavos != null && Number.isNaN(ofertaCentavos)) return setErro("Valor da oferta inválido.");
    iniciar(async () => {
      const r = await enviarRelatorio({
        encontroId,
        ambiente,
        presentes: [...presentes],
        visitantes: visitantes
          .filter((v) => v.nome.trim())
          .map((v) => ({ nome: v.nome, telefone: v.telefone.replace(/\D/g, "") || undefined })),
        decisoes,
        ofertaCentavos,
        observacoes: obs.trim() || null,
      });
      if (r && !r.ok) setErro(r.erro);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-medium">Quem veio? ({presentes.size + visitantes.filter((v) => v.nome.trim()).length})</h2>
          <button type="button" className="text-sm text-slate-500" onClick={() => setPresentes(new Set(pessoas.map((p) => p.id)))}>
            Marcar todos
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {pessoas.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => alternar(p.id)}
              className={`rounded-xl border p-3 text-left text-sm ${
                presentes.has(p.id) ? "border-emerald-500 bg-emerald-50 font-medium" : "border-slate-200 bg-white"
              }`}
            >
              {presentes.has(p.id) ? "✓ " : ""}
              {p.nome}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Visitantes novos</h2>
        {visitantes.map((v, i) => (
          <div key={i} className="flex gap-2">
            <input
              className="flex-1 rounded-lg border border-slate-300 p-2"
              placeholder="Nome"
              value={v.nome}
              onChange={(e) => setVisitantes((l) => l.map((x, k) => (k === i ? { ...x, nome: e.target.value } : x)))}
            />
            <input
              className="w-36 rounded-lg border border-slate-300 p-2"
              placeholder="WhatsApp"
              inputMode="tel"
              value={v.telefone}
              onChange={(e) => setVisitantes((l) => l.map((x, k) => (k === i ? { ...x, telefone: e.target.value } : x)))}
            />
            <button type="button" aria-label="Remover" className="px-2 text-slate-400" onClick={() => setVisitantes((l) => l.filter((_, k) => k !== i))}>
              ✕
            </button>
          </div>
        ))}
        <button type="button" className="self-start rounded-lg border border-dashed border-slate-400 px-3 py-2 text-sm"
          onClick={() => setVisitantes((l) => [...l, { nome: "", telefone: "" }])}>
          + Visitante
        </button>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Decisões / conversões
          <div className="flex items-center gap-2">
            <button type="button" className="h-10 w-10 rounded-lg border border-slate-300" onClick={() => setDecisoes((d) => Math.max(0, d - 1))}>−</button>
            <span className="w-6 text-center text-lg font-semibold">{decisoes}</span>
            <button type="button" className="h-10 w-10 rounded-lg border border-slate-300" onClick={() => setDecisoes((d) => d + 1)}>+</button>
          </div>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Oferta (R$)
          <input className="rounded-lg border border-slate-300 p-2" inputMode="decimal" placeholder="0,00" value={oferta} onChange={(e) => setOferta(e.target.value)} />
        </label>
      </section>

      <label className="flex flex-col gap-1 text-sm">
        Observações / pedidos de oração
        <textarea className="rounded-lg border border-slate-300 p-2" rows={3} value={obs} onChange={(e) => setObs(e.target.value)} />
      </label>

      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <button type="button" disabled={enviando} onClick={enviar} className="rounded-xl bg-slate-900 py-3 font-medium text-white disabled:opacity-60">
        {enviando ? "Enviando…" : "Enviar relatório"}
      </button>
    </div>
  );
}
