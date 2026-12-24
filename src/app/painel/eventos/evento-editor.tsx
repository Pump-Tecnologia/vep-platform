"use client";

import { AcaoSegura } from "@/components/acao-segura";
import { Acao } from "@/components/acao";
import { useState } from "react";
import { Icone } from "@/components/icone";
import { corEvento, ICONES_EVENTO, iconeEvento } from "@/lib/evento-visual";
import { slugify } from "@/lib/format";
import { CampoIdentidade } from "@/modulos/identidade/campo";
import { useRouter } from "next/navigation";

/** Formato que a tela edita (datas em ISO com fuso, valores em centavos). */
export interface ConfigTela {
  evento: {
    igreja_id: string;
    nome: string;
    slug: string;
    descricao: string | null;
    local: string | null;
    /** Vazio = data ainda não definida. */
    inicio: string | null;
    fim: string | null;
    status: "rascunho" | "publicado" | "encerrado" | "cancelado";
    max_parcelas: number;
    idade_maioridade: number;
    exige_autorizacao_menor: boolean;
    tem_onibus: boolean;
    tem_hospedagem: boolean;
    tem_inscricao: boolean;
    alcance: "igreja" | "organizacao";
    cor: string | null;
    icone: string | null;
    capa_url?: string | null;
    alojamentos?: ("quarto" | "barraca")[];
  };
  tipos: { id?: string | null; chave: string; nome: string; idade_min?: number | null; idade_max?: number | null }[];
  lotes: { id?: string | null; nome: string; inicio: string; fim: string; vagas?: number | null; precos: Record<string, number> }[];
  onibus: {
    id?: string | null;
    nome: string;
    cidade_saida: string;
    local_saida?: string | null;
    saida_em?: string | null;
    capacidade: number;
  }[];
}

// Horário de Brasília (sem horário de verão desde 2019)
const FUSO = "-03:00";
const paraLocal = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(Date.parse(iso) - 3 * 3600e3);
  return d.toISOString().slice(0, 16);
};
const paraIso = (local: string) => (local ? `${local}:00${FUSO}` : "");

const paraReais = (c: number | undefined) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
const paraCentavos = (s: string) => {
  const limpo = s.replace(/[^\d,.-]/g, "");
  if (!limpo) return undefined;
  const n = Number(limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
};

const input = "campo w-full";
const label = "flex flex-col gap-1 text-sm text-suave";
const card = "flex flex-col gap-4 rounded-xl superficie p-5";

let seq = 0;
const novaChave = () => `novo-${Date.now()}-${seq++}`;

export function EventoEditor({
  inicial,
  igrejas,
  eventoId,
  temInscricoes = false,
}: {
  inicial: ConfigTela;
  igrejas: { id: string; nome: string }[];
  eventoId?: string;
  temInscricoes?: boolean;
}) {
  const router = useRouter();
  const [c, setC] = useState<ConfigTela>(inicial);
  const [slugManual, setSlugManual] = useState(!!eventoId);
  const [precosTexto, setPrecosTexto] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      inicial.lotes.flatMap((l, i) => Object.entries(l.precos).map(([k, v]) => [`${i}:${k}`, paraReais(v)])),
    ),
  );
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const setEvento = (p: Partial<ConfigTela["evento"]>) => setC((x) => ({ ...x, evento: { ...x.evento, ...p } }));
  const setTipo = (i: number, p: Partial<ConfigTela["tipos"][number]>) =>
    setC((x) => ({ ...x, tipos: x.tipos.map((t, j) => (j === i ? { ...t, ...p } : t)) }));
  const setLote = (i: number, p: Partial<ConfigTela["lotes"][number]>) =>
    setC((x) => ({ ...x, lotes: x.lotes.map((l, j) => (j === i ? { ...l, ...p } : l)) }));
  const setBus = (i: number, p: Partial<ConfigTela["onibus"][number]>) =>
    setC((x) => ({ ...x, onibus: x.onibus.map((o, j) => (j === i ? { ...o, ...p } : o)) }));

  function removerLote(i: number) {
    // Reindexa os textos de preço (chave = índice do lote)
    setPrecosTexto((pt) => {
      const novo: Record<string, string> = {};
      for (const [k, v] of Object.entries(pt)) {
        const [li, tk] = k.split(":");
        const n = Number(li);
        if (n < i) novo[k] = v;
        else if (n > i) novo[`${n - 1}:${tk}`] = v;
      }
      return novo;
    });
    setC((x) => ({ ...x, lotes: x.lotes.filter((_, j) => j !== i) }));
  }

  async function salvar(status?: ConfigTela["evento"]["status"]) {
    setErro(null);
    setOk(null);
    const corpo: ConfigTela = {
      ...c,
      evento: { ...c.evento, status: status ?? c.evento.status, descricao: c.evento.descricao || null, local: c.evento.local || null },
      lotes: c.lotes.map((l, i) => ({
        ...l,
        precos: Object.fromEntries(
          c.tipos
            .map((t) => [t.chave, paraCentavos(precosTexto[`${i}:${t.chave}`] ?? "")] as const)
            .filter(([, v]) => v != null) as [string, number][],
        ),
      })),
      onibus: c.evento.tem_inscricao && c.evento.tem_onibus ? c.onibus : [],
    };
    setSalvando(true);
    try {
      const res = await fetch(eventoId ? `/api/painel/eventos/${eventoId}` : "/api/painel/eventos", {
        method: eventoId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar");
      if (!eventoId) {
        router.push(`/painel/eventos/${data.id}`);
        return;
      }
      setC(corpo);
      setOk("Salvo ✓");
      router.refresh();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setSalvando(false);
    }
  }

  const e = c.evento;

  return (
    <div className="flex flex-col gap-5" data-espaco="evento" style={corEvento(e.cor)}>
      <section className={card}>
          <CampoIdentidade cor={e.cor} imagem={e.capa_url ?? null} aoMudar={setEvento}>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Desenho">
              {ICONES_EVENTO.map((n) => (
                <button key={n} type="button" className="escolha !p-2.5" aria-pressed={iconeEvento(e.icone) === n} aria-label={`Desenho ${n}`} onClick={() => setEvento({ icone: n })}><Icone nome={n} cheio /></button>
              ))}
            </div>
          </CampoIdentidade>
        {igrejas.length > 1 && (
          <label className={label}>
            Igreja
            <select className={input} value={e.igreja_id} disabled={!!eventoId} onChange={(ev) => setEvento({ igreja_id: ev.target.value })}>
              {igrejas.map((ig) => (
                <option key={ig.id} value={ig.id}>
                  {ig.nome}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={label}>
          Nome
          <input
            className={input}
            value={e.nome}
            onChange={(ev) => setEvento({ nome: ev.target.value, ...(slugManual ? {} : { slug: slugify(ev.target.value) }) })}
          />
        </label>
        <label className={label}>
          Endereço da página
          <div className="flex items-center gap-1 text-suave">
            <span className="text-sm">/e/</span>
            <input
              className={input}
              value={e.slug}
              onChange={(ev) => {
                setSlugManual(true);
                setEvento({ slug: slugify(ev.target.value) });
              }}
            />
          </div>
          {temInscricoes && <span className="text-xs text-atencao">Já tem inscrições: mudar o endereço quebra links já enviados.</span>}
        </label>
        <label className={label}>
          Descrição
          <textarea className={input} rows={3} value={e.descricao ?? ""} onChange={(ev) => setEvento({ descricao: ev.target.value })} />
        </label>
        <label className={label}>
          Local
          <input className={input} value={e.local ?? ""} onChange={(ev) => setEvento({ local: ev.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Início
            <input className={input} type="datetime-local" value={paraLocal(e.inicio)} onChange={(ev) => setEvento({ inicio: paraIso(ev.target.value) })} />
          </label>
          <label className={label}>
            Fim
            <input className={input} type="datetime-local" value={paraLocal(e.fim)} onChange={(ev) => setEvento({ fim: paraIso(ev.target.value) })} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pra quem">
          {([["igreja", "Só esta igreja"], ["organizacao", "Todas as igrejas"]] as const).map(([v, nome]) => (
            <button key={v} type="button" className="escolha" aria-pressed={e.alcance === v} onClick={() => setEvento({ alcance: v })}>{nome}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={e.tem_inscricao} disabled={temInscricoes} onChange={(ev) => setEvento({ tem_inscricao: ev.target.checked })} />
          Precisa de inscrição
        </label>
        {e.tem_inscricao && <>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Parcelas no cartão (máx.)
            <input className={input} type="number" min={1} max={21} value={e.max_parcelas} onChange={(ev) => setEvento({ max_parcelas: Number(ev.target.value) || 1 })} />
          </label>
          <label className={label}>
            Maioridade (anos)
            <input className={input} type="number" min={0} max={21} value={e.idade_maioridade} onChange={(ev) => setEvento({ idade_maioridade: Number(ev.target.value) || 0 })} />
          </label>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={e.exige_autorizacao_menor} onChange={(ev) => setEvento({ exige_autorizacao_menor: ev.target.checked })} />
            Exigir autorização do responsável para menores
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={e.tem_onibus} onChange={(ev) => setEvento({ tem_onibus: ev.target.checked })} />
            Tem ônibus
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={e.tem_hospedagem} onChange={(ev) => setEvento({ tem_hospedagem: ev.target.checked })} />
            Tem hospedagem
          </label>
          {e.tem_hospedagem && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Alojamento">
              {([["barraca", "Barraca"], ["quarto", "Quarto"]] as const).map(([v, nome]) => {
                const tem = e.alojamentos ?? ["quarto"];
                return <button key={v} type="button" className="escolha" aria-pressed={tem.includes(v)} onClick={() => { const novo = tem.includes(v) ? tem.filter((x) => x !== v) : [...tem, v]; if (novo.length) setEvento({ alojamentos: novo }); }}>{nome}</button>;
              })}
            </div>
          )}
        </div>
        </>}
      </section>

      {e.tem_inscricao && <>
      <section className={card}>
        <h2 className="text-lg font-semibold">Tipos de ingresso</h2>
        {c.tipos.map((t, i) => (
          <div key={t.chave} className="grid grid-cols-[1fr_5rem_5rem_auto] items-end gap-2">
            <label className={label}>
              Nome
              <input className={input} value={t.nome} onChange={(ev) => setTipo(i, { nome: ev.target.value })} />
            </label>
            <label className={label}>
              De
              <input className={input} type="number" min={0} value={t.idade_min ?? ""} onChange={(ev) => setTipo(i, { idade_min: ev.target.value === "" ? null : Number(ev.target.value) })} />
            </label>
            <label className={label}>
              Até
              <input className={input} type="number" min={0} value={t.idade_max ?? ""} onChange={(ev) => setTipo(i, { idade_max: ev.target.value === "" ? null : Number(ev.target.value) })} />
            </label>
            <Acao type="button" onClick={() => setC((x) => ({ ...x, tipos: x.tipos.filter((_, j) => j !== i) }))} icone="remover" rotulo="Remover" tom="perigo" />
          </div>
        ))}
        <Acao type="button" onClick={() => setC((x) => ({ ...x, tipos: [...x.tipos, { chave: novaChave(), nome: "", idade_min: null, idade_max: null }] }))} icone="mais" rotulo="Adicionar tipo de ingresso" tom="suave" />
      </section>

      <section className={card}>
        <h2 className="text-lg font-semibold">Lotes e preços</h2>
        {c.lotes.map((l, i) => (
          <div key={l.id ?? `n${i}`} className="flex flex-col gap-2 pb-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1.5fr_1.5fr_0.8fr]">
              <label className={label}>
                Nome
                <input className={input} value={l.nome} onChange={(ev) => setLote(i, { nome: ev.target.value })} />
              </label>
              <label className={label}>
                Início
                <input className={input} type="datetime-local" value={paraLocal(l.inicio)} onChange={(ev) => setLote(i, { inicio: paraIso(ev.target.value) })} />
              </label>
              <label className={label}>
                Fim
                <input className={input} type="datetime-local" value={paraLocal(l.fim)} onChange={(ev) => setLote(i, { fim: paraIso(ev.target.value) })} />
              </label>
              <label className={label}>
                Vagas (opcional)
                <input className={input} type="number" min={1} value={l.vagas ?? ""} onChange={(ev) => setLote(i, { vagas: ev.target.value === "" ? null : Number(ev.target.value) })} />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {c.tipos.map((t) => (
                <label key={t.chave} className={label}>
                  {t.nome || "Tipo"} (R$)
                  <input
                    className={input}
                    inputMode="decimal"
                    placeholder="0,00"
                    value={precosTexto[`${i}:${t.chave}`] ?? ""}
                    onChange={(ev) => setPrecosTexto((pt) => ({ ...pt, [`${i}:${t.chave}`]: ev.target.value }))}
                  />
                </label>
              ))}
            </div>
            <Acao type="button" onClick={() => removerLote(i)} icone="remover" rotulo="Remover lote" tom="perigo" />
          </div>
        ))}
        <Acao type="button" onClick={() =>
            setC((x) => {
              const ultimo = x.lotes.at(-1);
              const inicio = ultimo?.fim ?? new Date().toISOString();
              return { ...x, lotes: [...x.lotes, { nome: `${x.lotes.length + 1}º lote`, inicio, fim: x.evento.inicio ?? "", vagas: null, precos: {} }] };
            })
          } icone="mais" rotulo="Adicionar lote" tom="suave" />
      </section>

      </>}

      {e.tem_inscricao && e.tem_onibus && (
        <section className={card}>
          <h2 className="text-lg font-semibold">Ônibus</h2>
          {c.onibus.map((o, i) => (
            <div key={o.id ?? `b${i}`} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-5">
              <label className={label}>
                Nome
                <input className={input} value={o.nome} onChange={(ev) => setBus(i, { nome: ev.target.value })} />
              </label>
              <label className={label}>
                Cidade de saída
                <input className={input} value={o.cidade_saida} onChange={(ev) => setBus(i, { cidade_saida: ev.target.value })} />
              </label>
              <label className={label}>
                Saída
                <input className={input} type="datetime-local" value={paraLocal(o.saida_em)} onChange={(ev) => setBus(i, { saida_em: paraIso(ev.target.value) || null })} />
              </label>
              <label className={label}>
                Lugares
                <input className={input} type="number" min={1} value={o.capacidade} onChange={(ev) => setBus(i, { capacidade: Number(ev.target.value) || 1 })} />
              </label>
              <Acao type="button" onClick={() => setC((x) => ({ ...x, onibus: x.onibus.filter((_, j) => j !== i) }))} icone="remover" rotulo="Remover" tom="perigo" />
            </div>
          ))}
          <Acao type="button" onClick={() => setC((x) => ({ ...x, onibus: [...x.onibus, { nome: `Ônibus ${x.onibus.length + 1}`, cidade_saida: "", capacidade: 46 }] }))} icone="mais" rotulo="Adicionar ônibus" tom="suave" />
        </section>
      )}

      {erro && <p className="rounded-lg bg-erro-leve p-3 text-erro">{erro}</p>}
      {ok && <p className="rounded-lg bg-ok-leve p-3 text-ok">{ok}</p>}

      <div className="sticky bottom-24 z-10 flex items-center gap-2 self-end rounded-xl superficie p-2 md:bottom-4">
        <Acao type="button" disabled={salvando} onClick={() => salvar()} icone="salvar" rotulo="Salvar" tom={e.status === "publicado" ? "cheio" : "suave"} />
        {e.status !== "publicado" ? (
          <Acao disabled={salvando} onClick={() => salvar("publicado")} icone="publicar" rotulo="Salvar e publicar" />
        ) : (
          <AcaoSegura disabled={salvando} aoConfirmar={() => salvar("encerrado")} icone="cancelar" rotulo={e.tem_inscricao ? "Encerrar inscrições" : "Encerrar"} />
        )}
      </div>
    </div>
  );
}
