"use client";

import { refIdade } from "@/lib/datas";
import { Acao } from "@/components/acao";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { brl } from "@/lib/format";

export interface OpcoesEvento {
  slug: string;
  inicio: string | null;
  maxParcelas: number;
  idadeMaioridade: number;
  exigeAutorizacao: boolean;
  tipos: { id: string; nome: string; idade_min: number | null; idade_max: number | null; valor: number | null }[];
  onibus: { id: string; nome: string; cidade_saida: string }[];
}

/** Quem está logado no app: já vem preenchido e inscreve a família com um toque. */
export interface ContaInscricao {
  eu: PessoaConta & { telefone: string | null; email: string | null };
  jaVou: boolean;
  familia: (PessoaConta & { parentesco: string })[];
}
interface PessoaConta { id: string; nome: string; cpf: string | null; data_nascimento: string | null; sexo: "M" | "F" | null }

interface Participante {
  pessoa_id?: string;
  nome: string;
  cpf: string;
  data_nascimento: string;
  sexo: "" | "M" | "F";
  onibus_id: string;
  restricoes_alimentares: string;
  resp_nome: string;
  resp_cpf: string;
  resp_telefone: string;
  resp_parentesco: string;
  aceite: boolean;
}

const vazio = (): Participante => ({
  nome: "",
  cpf: "",
  data_nascimento: "",
  sexo: "",
  onibus_id: "",
  restricoes_alimentares: "",
  resp_nome: "",
  resp_cpf: "",
  resp_telefone: "",
  resp_parentesco: "",
  aceite: false,
});

const daConta = (p: PessoaConta): Participante => ({ ...vazio(), pessoa_id: p.id, nome: p.nome, cpf: p.cpf ?? "", data_nascimento: p.data_nascimento ?? "", sexo: p.sexo ?? "" });

function idadeEm(nasc: string, ref: Date) {
  if (!nasc) return null;
  const n = new Date(nasc + "T12:00:00Z");
  let i = ref.getUTCFullYear() - n.getUTCFullYear();
  const m = ref.getUTCMonth() - n.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < n.getUTCDate())) i--;
  return i;
}

const input = "campo w-full";
const label = "flex flex-col gap-1 text-sm text-suave";

type Forma = "PIX" | "CREDIT_CARD" | "BOLETO" | "DINHEIRO" | "MAQUININHA";

const ROTULO: Record<Forma, string> = {
  PIX: "PIX",
  CREDIT_CARD: "Cartão",
  BOLETO: "Boleto",
  DINHEIRO: "Dinheiro",
  MAQUININHA: "Maquininha",
};

export function InscricaoForm({
  opcoes,
  endpoint = "/api/inscricoes",
  formas = ["PIX", "CREDIT_CARD", "BOLETO"],
  balcao = false,
  conta,
}: {
  opcoes: OpcoesEvento;
  endpoint?: string;
  formas?: Forma[];
  balcao?: boolean;
  conta?: ContaInscricao;
}) {
  const router = useRouter();
  const inicio = useMemo(() => refIdade(opcoes.inicio), [opcoes.inicio]);
  const [comprador, setComprador] = useState({ nome: conta?.eu.nome ?? "", cpf: conta?.eu.cpf ?? "", telefone: conta?.eu.telefone ?? "", email: conta?.eu.email ?? "" });
  const [euVou, setEuVou] = useState(!conta?.jaVou);
  const [parts, setParts] = useState<Participante[]>(conta?.jaVou ? [] : [conta ? daConta(conta.eu) : vazio()]);
  const [forma, setForma] = useState<Forma>(formas[0]);
  const [parcelas, setParcelas] = useState(1);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Participante 1 espelha o comprador quando "eu também vou"
  const lista = parts.map((p, i) =>
    i === 0 && euVou ? { ...p, pessoa_id: conta?.eu.id, nome: comprador.nome, cpf: comprador.cpf } : p,
  );

  const calc = lista.map((p) => {
    const idade = idadeEm(p.data_nascimento, inicio);
    const tipo =
      idade == null
        ? null
        : opcoes.tipos.find(
            (t) => (t.idade_min == null || idade >= t.idade_min) && (t.idade_max == null || idade <= t.idade_max),
          ) ?? null;
    return { idade, tipo, menor: idade != null && idade < opcoes.idadeMaioridade };
  });
  const total = calc.reduce((s, c) => s + (c.tipo?.valor ?? 0), 0);

  // No app a primeira ficha é a da própria pessoa: desmarcar tira a ficha, não deixa vazia
  function trocarEuVou(vou: boolean) {
    setEuVou(vou);
    if (conta) setParts((ps) => (vou ? [daConta(conta.eu), ...ps] : ps.slice(1)));
  }

  const set = (i: number, patch: Partial<Participante>) =>
    setParts((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!lista.length) return setErro("Escolha quem vai.");
    const semTipo = calc.findIndex((c) => !c.tipo);
    if (semTipo >= 0) return setErro(`Confira a data de nascimento do participante ${semTipo + 1}.`);

    setEnviando(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          evento_slug: opcoes.slug,
          comprador: { ...comprador, email: comprador.email || null },
          forma,
          parcelas: forma === "CREDIT_CARD" ? parcelas : 1,
          participantes: lista.map((p, i) => ({
            pessoa_id: p.pessoa_id,
            nome: p.nome,
            cpf: p.cpf || undefined,
            data_nascimento: p.data_nascimento,
            sexo: p.sexo,
            tipo_ingresso_id: calc[i].tipo!.id,
            onibus_id: p.onibus_id || null,
            restricoes_alimentares: p.restricoes_alimentares || null,
            autorizacao:
              calc[i].menor && opcoes.exigeAutorizacao
                ? {
                    responsavel_nome: p.resp_nome,
                    responsavel_cpf: p.resp_cpf,
                    responsavel_telefone: p.resp_telefone,
                    parentesco: p.resp_parentesco,
                    aceite: p.aceite,
                  }
                : null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Não foi possível concluir a inscrição.");
      router.push(`/pedido/${data.pedidoId}${balcao ? "?balcao=1" : conta ? "?app=1" : ""}`);
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3 rounded-xl superficie p-4">
        <legend className="contents"><span className="block text-lg font-semibold">{balcao ? "Comprador" : "Seus dados"}</span></legend>
        <label className={label}>
          Nome completo
          <input className={input} required value={comprador.nome} onChange={(e) => setComprador({ ...comprador, nome: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            CPF
            <input className={input} required inputMode="numeric" value={comprador.cpf} onChange={(e) => setComprador({ ...comprador, cpf: e.target.value })} />
          </label>
          <label className={label}>
            WhatsApp
            <input className={input} required inputMode="tel" value={comprador.telefone} onChange={(e) => setComprador({ ...comprador, telefone: e.target.value })} />
          </label>
        </div>
        <label className={label}>
          E-mail (opcional)
          <input className={input} type="email" value={comprador.email} onChange={(e) => setComprador({ ...comprador, email: e.target.value })} />
        </label>
        {!conta?.jaVou && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={euVou} onChange={(e) => trocarEuVou(e.target.checked)} />
            {balcao ? "O comprador também vai participar" : "Eu também vou participar"}
          </label>
        )}
      </fieldset>

      {lista.map((p, i) => (
        <fieldset key={i} className="flex flex-col gap-3 rounded-xl superficie p-4">
          <legend className="contents"><span className="block text-lg font-semibold">
            Participante {i + 1}
            {calc[i].tipo && (
              <span className="ml-2 text-sm font-normal text-suave">
                {calc[i].tipo!.nome}, {calc[i].tipo!.valor ? brl(calc[i].tipo!.valor!) : "Isento"}
              </span>
            )}
          </span></legend>
          {!(i === 0 && euVou) && (
            <>
              <label className={label}>
                Nome completo
                <input className={input} required value={p.nome} onChange={(e) => set(i, { nome: e.target.value })} />
              </label>
              <label className={label}>
                CPF {calc[i].menor ? "(opcional para menores)" : ""}
                <input className={input} inputMode="numeric" required={!calc[i].menor} value={p.cpf} onChange={(e) => set(i, { cpf: e.target.value })} />
              </label>
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              Nascimento
              <input className={input} type="date" required value={p.data_nascimento} onChange={(e) => set(i, { data_nascimento: e.target.value })} />
            </label>
            <label className={label}>
              Sexo
              <select className={input} required value={p.sexo} onChange={(e) => set(i, { sexo: e.target.value as Participante["sexo"] })}>
                <option value="">Selecione</option>
                <option value="F">Feminino</option>
                <option value="M">Masculino</option>
              </select>
            </label>
          </div>
          {opcoes.onibus.length > 0 && (
            <label className={label}>
              Transporte
              <select className={input} value={p.onibus_id} onChange={(e) => set(i, { onibus_id: e.target.value })}>
                <option value="">Vou por conta própria</option>
                {opcoes.onibus.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}, saída de {o.cidade_saida}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={label}>
            Alergias ou restrições alimentares
            <input className={input} value={p.restricoes_alimentares} onChange={(e) => set(i, { restricoes_alimentares: e.target.value })} />
          </label>

          {calc[i].menor && opcoes.exigeAutorizacao && (
            <div className="flex flex-col gap-3 rounded-lg bg-atencao-leve p-3">
              <p className="text-sm font-semibold text-atencao">Autorização do responsável (menor de idade)</p>
              <label className={label}>
                Nome do responsável
                <input className={input} required value={p.resp_nome} onChange={(e) => set(i, { resp_nome: e.target.value })} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>
                  CPF do responsável
                  <input className={input} required inputMode="numeric" value={p.resp_cpf} onChange={(e) => set(i, { resp_cpf: e.target.value })} />
                </label>
                <label className={label}>
                  Telefone
                  <input className={input} required inputMode="tel" value={p.resp_telefone} onChange={(e) => set(i, { resp_telefone: e.target.value })} />
                </label>
              </div>
              <label className={label}>
                Parentesco
                <input className={input} required placeholder="Mãe, pai, tio…" value={p.resp_parentesco} onChange={(e) => set(i, { resp_parentesco: e.target.value })} />
              </label>
              <label className="flex items-start gap-2 text-sm text-atencao">
                <input type="checkbox" required checked={p.aceite} onChange={(e) => set(i, { aceite: e.target.checked })} className="mt-1" />
                Autorizo a participação do menor no evento, declaro ser seu responsável legal e que as informações são verdadeiras.
              </label>
            </div>
          )}

          {(i > 0 || (conta && !euVou)) && (
            <Acao type="button" onClick={() => setParts((ps) => ps.filter((_, j) => j !== i))} icone="remover" rotulo="Remover participante" tom="perigo" />
          )}
        </fieldset>
      ))}

      {conta && conta.familia.some((f) => !lista.some((p) => p.pessoa_id === f.id)) && (
        <div className="flex flex-wrap gap-2">
          {conta.familia.filter((f) => !lista.some((p) => p.pessoa_id === f.id)).map((f) => (
            <button key={f.id} type="button" className="escolha" onClick={() => setParts((ps) => [...ps, { ...daConta(f), resp_nome: comprador.nome, resp_cpf: comprador.cpf, resp_telefone: comprador.telefone, resp_parentesco: f.parentesco }])}>+ {f.nome.split(" ")[0]}</button>
          ))}
        </div>
      )}
      <Acao type="button" onClick={() => setParts((ps) => [...ps, vazio()])} icone="mais" rotulo="Adicionar participante (família, filhos)" tom="suave" />

      <fieldset className="flex flex-col gap-3 rounded-xl superficie p-4">
        <legend className="contents"><span className="block text-lg font-semibold">Pagamento</span></legend>
        <div className="grid grid-cols-3 gap-2">
          {formas.map((v) => [v, ROTULO[v]] as const).map(([v, t]) => (
            <button
              key={v}
              type="button"
              onClick={() => setForma(v)}
              aria-pressed={forma === v}
              className="escolha"
            >
              {t}
            </button>
          ))}
        </div>
        {forma === "CREDIT_CARD" && opcoes.maxParcelas > 1 && (
          <label className={label}>
            Parcelas
            <select className={input} value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
              {Array.from({ length: opcoes.maxParcelas }, (_, k) => k + 1).map((n) => (
                <option key={n} value={n}>
                  {n}x de {brl(Math.ceil(total / n))}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="flex justify-between text-lg">
          <span>Total</span>
          <strong>{brl(total)}</strong>
        </p>
      </fieldset>

      {erro && <p className="rounded-lg bg-erro-leve p-3 text-erro">{erro}</p>}

      <Acao type="submit" disabled={enviando} icone={balcao && (forma === "DINHEIRO" || forma === "MAQUININHA") ? "receber" : "confirmar"} rotulo={balcao && (forma === "DINHEIRO" || forma === "MAQUININHA") ? "Registrar venda paga" : "Confirmar inscrição"} className="acao-grande">{brl(total)}</Acao>
    </form>
  );
}
