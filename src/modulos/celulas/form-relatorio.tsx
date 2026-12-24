"use client";

import { Acao } from "@/components/acao";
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
          <Acao type="button" onClick={() => setPresentes(new Set(pessoas.map((p) => p.id)))} icone="todos" rotulo="Marcar todos" tom="suave" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          {pessoas.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => alternar(p.id)}
              aria-pressed={presentes.has(p.id)}
              className={`rounded-xl p-3 text-left text-sm ${
                presentes.has(p.id) ? "bg-cor font-semibold text-sobre" : "superficie"
              }`}
            >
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
              className="campo flex-1"
              placeholder="Nome"
              value={v.nome}
              onChange={(e) => setVisitantes((l) => l.map((x, k) => (k === i ? { ...x, nome: e.target.value } : x)))}
            />
            <input
              className="campo w-36"
              placeholder="WhatsApp"
              inputMode="tel"
              value={v.telefone}
              onChange={(e) => setVisitantes((l) => l.map((x, k) => (k === i ? { ...x, telefone: e.target.value } : x)))}
            />
            <Acao type="button" onClick={() => setVisitantes((l) => l.filter((_, k) => k !== i))} icone="fechar" rotulo="Remover" tom="suave" />
          </div>
        ))}
        <Acao type="button" onClick={() => setVisitantes((l) => [...l, { nome: "", telefone: "" }])} icone="mais" rotulo="Adicionar visitante" tom="suave" />
      </section>

      <section className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Decisões / conversões
          <div className="flex items-center gap-2">
            <Acao type="button" onClick={() => setDecisoes((d) => Math.max(0, d - 1))} icone="menos" rotulo="Diminuir" tom="suave" />
            <span className="w-6 text-center text-lg font-semibold">{decisoes}</span>
            <Acao type="button" onClick={() => setDecisoes((d) => d + 1)} icone="mais" rotulo="Aumentar" tom="suave" />
          </div>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Oferta (R$)
          <input className="campo" inputMode="decimal" placeholder="0,00" value={oferta} onChange={(e) => setOferta(e.target.value)} />
        </label>
      </section>

      <label className="flex flex-col gap-1 text-sm">
        Observações / pedidos de oração
        <textarea className="campo" rows={3} value={obs} onChange={(e) => setObs(e.target.value)} />
      </label>

      {erro && <p className="text-sm text-erro">{erro}</p>}
      <Acao type="button" disabled={enviando} onClick={enviar} icone="enviar" rotulo="Enviar relatório" className="self-end" />
    </div>
  );
}
