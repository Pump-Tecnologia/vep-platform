"use client";

import { Acao } from "@/components/acao";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PedidoCompleto } from "@/lib/pedidos/operacao";
import { brl } from "@/lib/format";

/**
 * Ações da equipe sobre o pedido.
 */

type Pode = { baixa: boolean; cobranca: boolean; cancelar: boolean; reembolsar: boolean; transferir: boolean };
type Painel = null | "baixa" | "cobranca" | "cancelar" | "reembolsar" | { transferir: string };

const centavos = (s: string) => {
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");

const campo = "campo";

export function AcoesPedido({ pedido, pode }: { pedido: PedidoCompleto; pode: Pode }) {
  const router = useRouter();
  const [painel, setPainel] = useState<Painel>(null);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [selecionadas, setSelecionadas] = useState<string[]>([]);

  const ativas = pedido.inscricoes.filter((i) => i.status !== "cancelada");
  const aberto = pedido.status === "pendente" || pedido.status === "expirado";
  const credito = pedido.saldo.pago - pedido.saldo.reembolsado;

  async function enviar(url: string, corpo: object, sucesso: string) {
    setEnviando(true);
    setMsg(null);
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    setEnviando(false);
    if (!res.ok) return setMsg({ ok: false, texto: data?.error ?? "Falhou." });
    setMsg({ ok: true, texto: sucesso });
    setPainel(null);
    setSelecionadas([]);
    router.refresh();
  }

  const base = `/api/painel/pedidos/${pedido.id}`;

  return (
    <section className="flex flex-col gap-3">
      {pedido.inscricoes.length > 0 && <>
      <h2 className="font-semibold">Inscrições</h2>
      <ul className="rounded-xl superficie p-2">
        {pedido.inscricoes.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <label className="flex items-center gap-2">
              {pode.cancelar && i.status !== "cancelada" && (
                <input
                  type="checkbox"
                  checked={selecionadas.includes(i.id)}
                  onChange={(e) => setSelecionadas((s) => (e.target.checked ? [...s, i.id] : s.filter((x) => x !== i.id)))}
                />
              )}
              <span className={i.status === "cancelada" ? "text-suave line-through" : ""}>
                {i.pessoas.nome} · {i.tipos_ingresso.nome}
                {i.lotes && ` · ${i.lotes.nome}`} · {brl(i.valor_centavos)}
              </span>
              <span className="text-xs text-suave">{i.status}</span>
            </label>
            {pode.transferir && i.status !== "cancelada" && (
              <Acao onClick={() => setPainel({ transferir: i.id })} icone="trocar" rotulo="Transferir vaga" tom="suave" />
            )}
          </li>
        ))}
      </ul>
      </>}

      <div className="flex flex-wrap gap-2">
        {pode.baixa && aberto && pedido.saldo.saldo > 0 && (
          <Acao onClick={() => setPainel("baixa")} icone="receber" rotulo="Dar baixa manual" tom="suave" />
        )}
        {pode.cobranca && pedido.status === "pendente" && pedido.saldo.saldo > 0 && (
          <Acao onClick={() => setPainel("cobranca")} icone="cobrar" rotulo="Nova cobrança" tom="suave" />
        )}
        {pode.cancelar && ativas.length > 0 && (pedido.status === "pendente" || pedido.status === "pago") && (
          <Acao onClick={() => setPainel("cancelar")} icone="cancelar" rotulo={selecionadas.length ? `Cancelar ${selecionadas.length} selecionadas` : "Cancelar pedido"} tom="perigo">{selecionadas.length || null}</Acao>
        )}
        {pode.reembolsar && credito > 0 && (
          <Acao onClick={() => setPainel("reembolsar")} icone="reembolsar" rotulo="Reembolsar" tom="suave" />
        )}
      </div>

      {painel === "baixa" && (
        <FormBaixa saldo={pedido.saldo.saldo} enviando={enviando} onEnviar={(c) => enviar(`${base}/baixa`, c, "Baixa registrada.")} />
      )}
      {painel === "cobranca" && (
        <FormCobranca enviando={enviando} onEnviar={(c) => enviar(`${base}/cobranca`, c, "Cobrança gerada. Envie o link do pedido para a pessoa.")} />
      )}
      {painel === "cancelar" && (
        <FormCancelar
          parcial={selecionadas.length > 0 && selecionadas.length < ativas.length}
          pago={pedido.status === "pago"}
          podeReembolsar={pode.reembolsar}
          sugestao={
            selecionadas.length
              ? pedido.inscricoes.filter((i) => selecionadas.includes(i.id)).reduce((s, i) => s + i.valor_centavos, 0)
              : credito
          }
          enviando={enviando}
          onEnviar={(c) =>
            enviar(
              `${base}/cancelar`,
              { ...c, inscricoes: selecionadas.length && selecionadas.length < ativas.length ? selecionadas : undefined },
              "Cancelado.",
            )
          }
        />
      )}
      {painel === "reembolsar" && (
        <FormReembolso max={credito} enviando={enviando} onEnviar={(c) => enviar(`${base}/reembolsar`, c, "Reembolso solicitado.")} />
      )}
      {painel && typeof painel === "object" && (
        <FormTransferir
          enviando={enviando}
          onEnviar={(c) => enviar(`/api/painel/inscricoes/${painel.transferir}/transferir`, c, "Vaga transferida.")}
        />
      )}
      {msg && <p className={`text-sm ${msg.ok ? "text-ok" : "text-erro"}`}>{msg.texto}</p>}
    </section>
  );
}

function Caixa({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl superficie p-4">
      <h3 className="font-semibold">{titulo}</h3>
      {children}
    </div>
  );
}

function FormBaixa({ saldo, enviando, onEnviar }: { saldo: number; enviando: boolean; onEnviar: (c: object) => void }) {
  const [forma, setForma] = useState("DINHEIRO");
  const [valor, setValor] = useState(reais(saldo));
  const [obs, setObs] = useState("");
  const v = centavos(valor);
  return (
    <Caixa titulo="Baixa manual">
      <select className={campo} value={forma} onChange={(e) => setForma(e.target.value)}>
        <option value="DINHEIRO">Dinheiro</option>
        <option value="MAQUININHA">Maquininha</option>
        <option value="PIX">PIX direto na conta da igreja</option>
        <option value="ISENTO">Isento (cortesia)</option>
      </select>
      {forma !== "ISENTO" && <input className={campo} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />}
      <input className={campo} placeholder="Observação (opcional)" value={obs} onChange={(e) => setObs(e.target.value)} />
      <Acao disabled={enviando || (forma !== "ISENTO" && !(v > 0 && v <= saldo))} onClick={() => onEnviar({ forma, valor_centavos: forma === "ISENTO" ? undefined : v, observacao: obs || undefined })} icone="receber" rotulo="Confirmar baixa">{forma === "ISENTO" ? null : brl(v || 0)}</Acao>
    </Caixa>
  );
}

function FormCobranca({ enviando, onEnviar }: { enviando: boolean; onEnviar: (c: object) => void }) {
  const [forma, setForma] = useState("PIX");
  const [parcelas, setParcelas] = useState(1);
  return (
    <Caixa titulo="Nova cobrança (cancela a anterior)">
      <select className={campo} value={forma} onChange={(e) => setForma(e.target.value)}>
        <option value="PIX">PIX</option>
        <option value="BOLETO">Boleto</option>
        <option value="CREDIT_CARD">Cartão</option>
      </select>
      {forma === "CREDIT_CARD" && (
        <input className={campo} type="number" min={1} max={21} value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))} />
      )}
      <Acao disabled={enviando} onClick={() => onEnviar({ forma, parcelas: forma === "CREDIT_CARD" ? parcelas : 1 })} icone="salvar" rotulo="Gerar cobrança" />
    </Caixa>
  );
}

function FormCancelar({
  parcial,
  pago,
  podeReembolsar,
  sugestao,
  enviando,
  onEnviar,
}: {
  parcial: boolean;
  pago: boolean;
  podeReembolsar: boolean;
  sugestao: number;
  enviando: boolean;
  onEnviar: (c: object) => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [reembolsar, setReembolsar] = useState(false);
  const [valor, setValor] = useState(reais(sugestao));
  return (
    <Caixa titulo={parcial ? "Cancelar inscrições selecionadas" : "Cancelar pedido inteiro"}>
      <input className={campo} placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      {pago && podeReembolsar && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={reembolsar} onChange={(e) => setReembolsar(e.target.checked)} />
          Reembolsar
          {reembolsar && <input className={campo} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />}
        </label>
      )}
      <Acao disabled={enviando || motivo.trim().length < 3} onClick={() => onEnviar({ motivo, reembolso_centavos: reembolsar ? centavos(valor) : undefined })} icone="cancelar" rotulo="Confirmar cancelamento" tom="perigo" />
    </Caixa>
  );
}

function FormReembolso({ max, enviando, onEnviar }: { max: number; enviando: boolean; onEnviar: (c: object) => void }) {
  const [valor, setValor] = useState(reais(max));
  const [motivo, setMotivo] = useState("");
  const v = centavos(valor);
  return (
    <Caixa titulo={`Reembolso (até ${brl(max)})`}>
      <input className={campo} inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
      <input className={campo} placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <Acao disabled={enviando || !(v > 0 && v <= max) || motivo.trim().length < 3} onClick={() => onEnviar({ valor_centavos: v, motivo })} icone="reembolsar" rotulo="Reembolsar">{brl(v || 0)}</Acao>
    </Caixa>
  );
}

function FormTransferir({ enviando, onEnviar }: { enviando: boolean; onEnviar: (c: object) => void }) {
  const [f, setF] = useState({ nome: "", cpf: "", data_nascimento: "", sexo: "F", motivo: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Caixa titulo="Transferir vaga para outra pessoa">
      <input className={campo} placeholder="Nome completo" value={f.nome} onChange={set("nome")} />
      <input className={campo} placeholder="CPF" inputMode="numeric" value={f.cpf} onChange={set("cpf")} />
      <input className={campo} type="date" value={f.data_nascimento} onChange={set("data_nascimento")} />
      <select className={campo} value={f.sexo} onChange={set("sexo")}>
        <option value="F">Feminino</option>
        <option value="M">Masculino</option>
      </select>
      <input className={campo} placeholder="Motivo (opcional)" value={f.motivo} onChange={set("motivo")} />
      <Acao disabled={enviando || f.nome.trim().length < 3 || !f.data_nascimento} onClick={() => onEnviar({ ...f, cpf: f.cpf || undefined, motivo: f.motivo || undefined })} icone="salvar" rotulo="Transferir" />
    </Caixa>
  );
}
