"use client";

import { Acao } from "@/components/acao";
import { useState, useTransition, type ReactNode } from "react";
import { Capa } from "@/components/app/capa";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { enviarRelatorio } from "./acoes";

type Pessoa = { id: string; nome: string; frequentador: boolean };
type Visitante = { nome: string; telefone: string };

/** Estado e envio do relatório. A tela do app e a do painel mostram do seu jeito. */
function usarRelatorio(encontroId: string, ambiente: "app" | "painel") {
  const [presentes, setPresentes] = useState<Set<string>>(new Set());
  const [visitantes, setVisitantes] = useState<Visitante[]>([]);
  const [decisoes, setDecisoes] = useState(0);
  const [oferta, setOferta] = useState("");
  const [obs, setObs] = useState("");
  const [oracao, setOracao] = useState("");
  const [externo, setExterno] = useState(false);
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
        oracao: oracao.trim() || null,
        externo,
      });
      if (r && !r.ok) setErro(r.erro);
    });
  }

  const mudarVisitante = (i: number, v: Partial<Visitante>) => setVisitantes((l) => l.map((x, k) => (k === i ? { ...x, ...v } : x)));
  const veio = presentes.size + visitantes.filter((v) => v.nome.trim()).length;
  return { presentes, setPresentes, alternar, visitantes, setVisitantes, mudarVisitante, decisoes, setDecisoes, oferta, setOferta, obs, setObs, oracao, setOracao, externo, setExterno, erro, enviando, enviar, veio };
}

/** No app: menos de 1 minuto. Toca em quem veio, põe o visitante e envia. topo = a capa da célula. */
export function RelatorioApp({ encontroId, pessoas, cor, imagem, topo }: { encontroId: string; pessoas: Pessoa[]; cor?: string | null; imagem?: string | null; topo: ReactNode }) {
  const f = usarRelatorio(encontroId, "app");
  return (
    <div className="flex flex-col gap-2">
      <Capa cor={cor} imagem={imagem} topo={topo} className="capa-gente">
        <div className="rostos">
          {pessoas.map((p) => (
            <button key={p.id} type="button" aria-pressed={f.presentes.has(p.id)} onClick={() => f.alternar(p.id)}>
              <Avatar nome={p.nome} /><span className="certo"><Icone nome="salvar" /></span><span>{p.nome.split(" ")[0]}</span>
            </button>
          ))}
        </div>
        <div className="lado-a-lado !items-end">
          <span className="capa-conta"><b>{f.veio}</b><span className="ml-1.5">de {pessoas.length}</span></span>
          <button type="button" className="etiqueta !h-[50px] !px-5 !text-[15px]" onClick={() => f.setVisitantes((l) => [...l, { nome: "", telefone: "" }])}><Icone nome="pessoaMais" />Visitante</button>
        </div>
      </Capa>
      {f.visitantes.map((v, i) => (
        <div key={i} className="bloco flex items-center gap-2 !p-3">
          <input className="campo flex-1" placeholder="Nome" aria-label="Nome do visitante" value={v.nome} onChange={(e) => f.mudarVisitante(i, { nome: e.target.value })} autoFocus />
          <input className="campo w-32" placeholder="WhatsApp" inputMode="tel" aria-label="WhatsApp do visitante" value={v.telefone} onChange={(e) => f.mudarVisitante(i, { telefone: e.target.value })} />
          <button type="button" className="redondo claro" aria-label="Tirar visitante" onClick={() => f.setVisitantes((l) => l.filter((_, k) => k !== i))}><Icone nome="fechar" /></button>
        </div>
      ))}
      <div className="toque">
        <span className="ladrilho"><Icone nome="coracao" cheio /></span>
        <div><strong>Decisões</strong></div>
        <button type="button" className="redondo claro" aria-label="Uma a menos" disabled={!f.decisoes} onClick={() => f.setDecisoes((d) => Math.max(0, d - 1))}><Icone nome="menos" /></button>
        <b className="w-6 text-center text-xl font-semibold">{f.decisoes}</b>
        <button type="button" className="redondo claro" aria-label="Uma a mais" onClick={() => f.setDecisoes((d) => d + 1)}><Icone nome="mais" /></button>
      </div>
      <label className="toque">
        <span className="ladrilho"><Icone nome="contribuir" cheio /></span>
        <span className="toque-meio"><strong>Oferta</strong></span>
        <input className="campo w-32 text-right" inputMode="decimal" placeholder="R$ 0,00" value={f.oferta} onChange={(e) => f.setOferta(e.target.value)} />
      </label>
      <label className="toque">
        <span className="ladrilho"><Icone nome="igreja" cheio /></span>
        <span className="toque-meio"><strong>Fomos num culto ou evento</strong></span>
        <input type="checkbox" checked={f.externo} onChange={(e) => f.setExterno(e.target.checked)} />
      </label>
      <textarea className="campo !rounded-[26px] !px-5 !py-4" rows={2} placeholder="Pedidos de oração" aria-label="Pedidos de oração, só a liderança lê" value={f.oracao} onChange={(e) => f.setOracao(e.target.value)} />
      <textarea className="campo !rounded-[26px] !px-5 !py-4" rows={2} placeholder="Observações" aria-label="Observações" value={f.obs} onChange={(e) => f.setObs(e.target.value)} />
      {f.erro && <p role="alert" className="rounded-[22px] bg-erro-leve px-5 py-4 text-erro">{f.erro}</p>}
      <button type="button" className="pilula preta !min-h-16" disabled={f.enviando} onClick={f.enviar}><span>Enviar relatório</span><span><Icone nome="ir" /></span></button>
    </div>
  );
}

export function FormRelatorio({ encontroId, pessoas }: { encontroId: string; pessoas: Pessoa[] }) {
  const { presentes, setPresentes, alternar, visitantes, setVisitantes, mudarVisitante, decisoes, setDecisoes, oferta, setOferta, obs, setObs, oracao, setOracao, erro, enviando, enviar, veio } = usarRelatorio(encontroId, "painel");
  return (
    <div className="flex flex-col gap-5">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-medium">Quem veio? ({veio})</h2>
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
              onChange={(e) => mudarVisitante(i, { nome: e.target.value })}
            />
            <input
              className="campo w-36"
              placeholder="WhatsApp"
              inputMode="tel"
              value={v.telefone}
              onChange={(e) => mudarVisitante(i, { telefone: e.target.value })}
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
        Pedidos de oração
        <textarea className="campo" rows={2} value={oracao} onChange={(e) => setOracao(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Observações
        <textarea className="campo" rows={3} value={obs} onChange={(e) => setObs(e.target.value)} />
      </label>

      {erro && <p className="text-sm text-erro">{erro}</p>}
      <Acao type="button" disabled={enviando} onClick={enviar} icone="enviar" rotulo="Enviar relatório" className="self-end" />
    </div>
  );
}
