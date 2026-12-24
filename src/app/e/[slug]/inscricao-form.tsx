"use client";

import { refIdade } from "@/lib/datas";
import { Acao } from "@/components/acao";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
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
  /** Onde dá pra dormir. Com duas opções a pessoa escolhe. */
  alojamentos: Alojamento[];
}
type Alojamento = "barraca" | "quarto";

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
  alojamento: "" | Alojamento;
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
  alojamento: "",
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
const label = "rotulado text-sm text-suave flex flex-col gap-1";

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
  /** Fora do balcão a escolha vale pra inscrição inteira. */
  const [dorme, setDorme] = useState<"" | Alojamento>("");
  const [forma, setForma] = useState<Forma>(formas[0]);
  const [parcelas, setParcelas] = useState(1);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Participante 1 espelha o comprador quando "eu também vou"
  const lista = parts.map((p, i) => ({
    ...p,
    ...(i === 0 && euVou ? { pessoa_id: conta?.eu.id, nome: comprador.nome, cpf: comprador.cpf } : {}),
    ...(balcao ? {} : { alojamento: dorme }),
  }));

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
            alojamento: p.alojamento || null,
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

  const recebeNaHora = balcao && (forma === "DINHEIRO" || forma === "MAQUININHA");
  const naLista = (id: string) => parts.findIndex((p) => p.pessoa_id === id);
  // Quem já tem tudo no cadastro não vê ficha aberta: só confere se quiser
  const completo = (p: Participante, i: number) => !!(conta && p.pessoa_id && p.nome && p.data_nascimento && p.sexo && (p.cpf || calc[i].menor) && !(calc[i].menor && opcoes.exigeAutorizacao));

  const prontos = lista.flatMap((p, i) => (completo(p, i) ? [i] : []));

  const ficha = (p: Participante, i: number) => (
    <>
      {!(i === 0 && euVou) && (
        <>
          <label className={label}>
            Nome completo
            <input className={input} required value={p.nome} onChange={(e) => set(i, { nome: e.target.value })} />
          </label>
          <label className={label}>
            CPF {calc[i].menor ? "(opcional pra menor)" : ""}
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
            <option value=""></option>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </select>
        </label>
      </div>
      {opcoes.onibus.length > 0 && (
        <label className={label}>
          Transporte
          <select className={input} value={p.onibus_id} onChange={(e) => set(i, { onibus_id: e.target.value })}>
            <option value="">Por conta própria</option>
            {opcoes.onibus.map((o) => <option key={o.id} value={o.id}>{o.nome}, saída de {o.cidade_saida}</option>)}
          </select>
        </label>
      )}
      <label className={label}>
        Alergia ou restrição alimentar
        <input className={input} value={p.restricoes_alimentares} onChange={(e) => set(i, { restricoes_alimentares: e.target.value })} />
      </label>
      {calc[i].menor && opcoes.exigeAutorizacao && (
        <div className="mt-2 flex flex-col gap-3">
          <strong>Autorização do responsável</strong>
          <label className={label}>
            Nome
            <input className={input} required value={p.resp_nome} onChange={(e) => set(i, { resp_nome: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              CPF
              <input className={input} required inputMode="numeric" value={p.resp_cpf} onChange={(e) => set(i, { resp_cpf: e.target.value })} />
            </label>
            <label className={label}>
              Telefone
              <input className={input} required inputMode="tel" value={p.resp_telefone} onChange={(e) => set(i, { resp_telefone: e.target.value })} />
            </label>
          </div>
          <label className={label}>
            Parentesco
            <input className={input} required placeholder="Mãe, pai, tio" value={p.resp_parentesco} onChange={(e) => set(i, { resp_parentesco: e.target.value })} />
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" required checked={p.aceite} onChange={(e) => set(i, { aceite: e.target.checked })} />
            Autorizo a participação do menor no evento, declaro ser seu responsável legal e que as informações são verdadeiras.
          </label>
        </div>
      )}
    </>
  );

  const doisLugares = opcoes.alojamentos.length > 1;
  const LUGAR = { barraca: ["Barraca", "barraca"], quarto: ["Quarto", "quartos"] } as const;

  const remover = (i: number) => (i > 0 || (conta && !euVou)) && (
    <Acao type="button" onClick={() => setParts((ps) => ps.filter((_, j) => j !== i))} icone="remover" rotulo="Tirar da inscrição" tom="perigo" />
  );
  const bloco = balcao ? "superficie flex flex-col gap-3 rounded-xl p-4" : "bloco flex flex-col gap-3";
  const contaCompleta = !!(conta?.eu.cpf && conta.eu.telefone && conta.eu.nome);

  const comprar = !contaCompleta && (
        <fieldset className={bloco}>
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
          {!conta && (
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={euVou} onChange={(e) => trocarEuVou(e.target.checked)} />
              {balcao ? "O comprador também vai" : "Eu também vou"}
            </label>
          )}
        </fieldset>
      );

  return (
    <form onSubmit={enviar} className={`flex flex-col ${balcao ? "gap-6" : "gap-2"}`}>
      {!conta && comprar}

      {!balcao && doisLugares && (
        <section className="bloco-app">
          <h2>Onde você dorme</h2>
          <div className="par grid grid-cols-2 gap-2" role="radiogroup" aria-label="Onde você dorme">
            {(["barraca", "quarto"] as const).map((a) => (
              <label key={a} className="opcao">
                <span><Icone nome={LUGAR[a][1]} cheio /><span className="redondo claro">{dorme === a && <Icone nome="salvar" />}</span></span>
                {LUGAR[a][0]}
                <input type="radio" required name="alojamento" checked={dorme === a} onChange={() => setDorme(a)} />
              </label>
            ))}
          </div>
        </section>
      )}

      {/* no app, a família entra e sai com um toque */}
      {conta && (
        <section className="bloco-app">
          <h2>Quem vai</h2>
          {!conta.jaVou && <Pessoa nome={conta.eu.nome} sobre="Você" vai={euVou} aoTocar={() => trocarEuVou(!euVou)} />}
          {conta.familia.map((f) => {
            const i = naLista(f.id);
            return (
              <Pessoa key={f.id} nome={f.nome} sobre={f.parentesco} vai={i >= 0}
                aoTocar={() => setParts((ps) => (i >= 0 ? ps.filter((_, j) => j !== i) : [...ps, { ...daConta(f), resp_nome: comprador.nome, resp_cpf: comprador.cpf, resp_telefone: comprador.telefone, resp_parentesco: f.parentesco }]))} />
            );
          })}
        </section>
      )}

      {conta && comprar}

      {lista.map((p, i) => {
        const nome = p.nome.trim().split(" ")[0] || `Participante ${i + 1}`;
        const preco = calc[i].tipo && `${calc[i].tipo!.nome}, ${calc[i].tipo!.valor ? brl(calc[i].tipo!.valor!) : "Isento"}`;
        if (balcao)
          return (
            <fieldset key={i} className={bloco}>
              <legend className="contents"><span className="block text-lg font-semibold">Participante {i + 1}{preco && <span className="ml-2 text-sm font-normal text-suave">{preco}</span>}</span></legend>
              {ficha(p, i)}
              {doisLugares && (
                <div className="par grid grid-cols-2 gap-2" role="radiogroup" aria-label="Onde dorme">
                  {(["barraca", "quarto"] as const).map((a) => (
                    <label key={a} className="escolha flex items-center gap-2 has-checked:bg-cor has-checked:text-sobre">
                      <Icone nome={LUGAR[a][1]} cheio />{LUGAR[a][0]}
                      <input type="radio" required name={`alojamento-${i}`} checked={p.alojamento === a} onChange={() => set(i, { alojamento: a })} className="sr-only" />
                    </label>
                  ))}
                </div>
              )}
              {remover(i)}
            </fieldset>
          );
        if (completo(p, i)) return null;
        return (
          <fieldset key={p.pessoa_id ?? i} className="bloco flex flex-col gap-3">
            <legend className="contents"><span className="bloco-titulo !mb-0">{nome}{preco && <small>{preco}</small>}</span></legend>
            {ficha(p, i)}
            {!p.pessoa_id && remover(i)}
          </fieldset>
        );
      })}

      {balcao
        ? <Acao type="button" onClick={() => setParts((ps) => [...ps, vazio()])} icone="mais" rotulo="Adicionar participante" tom="suave" />
        : <button type="button" className="toque" onClick={() => setParts((ps) => [...ps, vazio()])}><span className="ladrilho"><Icone nome="pessoaMais" cheio /></span><span className="toque-meio"><strong>Mais alguém</strong></span><span className="redondo claro"><Icone nome="mais" /></span></button>}

      {prontos.length > 0 && (
        <details className="bloco group !py-0">
          <summary className="flex min-h-[70px] items-center justify-between font-semibold">Conferir dados<Icone nome="seta" className="icone transition-transform group-open:rotate-180" /></summary>
          <div className="flex flex-col gap-6 pb-5">{prontos.map((i) => <div key={lista[i].pessoa_id} className="flex flex-col gap-3">{prontos.length > 1 && <strong>{lista[i].nome.split(" ")[0]}</strong>}{ficha(lista[i], i)}</div>)}</div>
        </details>
      )}

      {(balcao || parts.length > 0) && <section className={balcao ? bloco : "bloco-app"}>
        <h2 className={balcao ? "text-lg font-semibold" : ""}>Pagamento</h2>
        <div className="grid grid-cols-3 gap-2">
          {formas.map((v) => <button key={v} type="button" onClick={() => setForma(v)} aria-pressed={forma === v} className={balcao ? "escolha" : "escolha !rounded-full !bg-superficie !py-3.5 !font-semibold aria-pressed:!bg-cor"}>{ROTULO[v]}</button>)}
        </div>
        {forma === "CREDIT_CARD" && opcoes.maxParcelas > 1 && (
          <select aria-label="Parcelas" className={input} value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
            {Array.from({ length: opcoes.maxParcelas }, (_, k) => k + 1).map((n) => <option key={n} value={n}>{n}x de {brl(Math.ceil(total / n))}</option>)}
          </select>
        )}
        {balcao && <p className="flex justify-between text-lg"><span>Total</span><strong>{brl(total)}</strong></p>}
      </section>}

      {erro && <p role="alert" className="rounded-[22px] bg-erro-leve px-5 py-4 text-erro">{erro}</p>}

      {balcao ? (
        <Acao type="submit" disabled={enviando} icone={recebeNaHora ? "receber" : "confirmar"} rotulo={recebeNaHora ? "Registrar venda paga" : "Confirmar inscrição"} className="acao-grande">{brl(total)}</Acao>
      ) : parts.length > 0 && (
        <div className="preto preto-fixo !flex-row !items-center !p-3.5 !pl-6">
          <div><strong className="block text-[25px] leading-tight tracking-[-0.04em]">{total ? brl(total).replace(/,00$/, "") : "Grátis"}</strong>{total > 0 && (forma === "CREDIT_CARD" && parcelas > 1 ? <small>{parcelas}x de {brl(Math.ceil(total / parcelas))}</small> : formas.includes("CREDIT_CARD") && opcoes.maxParcelas > 1 && <small>ou {opcoes.maxParcelas}x de {brl(Math.ceil(total / opcoes.maxParcelas))}</small>)}</div>
          <button type="submit" disabled={enviando} className="pilula pilula-simples !min-h-[46px] !flex-none !gap-2 !px-[18px]"><span>{total ? "Pagar" : "Confirmar"}</span><Icone nome="ir" /></button>
        </div>
      )}
    </form>
  );
}

function Pessoa({ nome, sobre, vai, aoTocar }: { nome: string; sobre: string; vai: boolean; aoTocar: () => void }) {
  return (
    <button type="button" className="toque" aria-pressed={vai} onClick={aoTocar}>
      <Avatar nome={nome} />
      <span className="toque-meio"><strong>{nome}</strong><small className="first-letter:uppercase">{sobre}</small></span>
      <span className={`redondo ${vai ? "" : "claro"}`}><Icone nome={vai ? "salvar" : "mais"} /></span>
    </button>
  );
}
