import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Acao } from "@/components/acao";
import { Dia } from "@/components/app/capa";
import { Responder } from "@/components/app/responder";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { agoraMs, diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import { lideraMinisterio, ministerioDoApp, UUID } from "@/lib/ministerios/acesso";
import { ensaiosDo, ordemDoCulto } from "@/lib/ministerios/culto";
import { iconeServir } from "@/lib/ministerios/icone";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { responderConvocacao, responderEnsaio } from "@/modulos/ministerios/acoes-culto";
import { Estado } from "@/modulos/ministerios/ui";
import { Repertorio } from "./repertorio";

export const metadata = { title: "Escala" };

export default function Page({ params }: PageProps<"/app/compromissos/[id]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Compromisso id={p.id} />)}</Suspense>;
}

type Pessoa = { nome: string };
const quando = (iso: string) => `${semanaCheia(diaDe(iso))}, ${horaDe(iso)}`;

/** O dia de quem serve: função, resposta, roupa, ensaio, repertório e ordem do culto. Ministério não tem identidade, então é preto e cinza. */
async function Compromisso({ id }: { id: string }) {
  if (!UUID.test(id)) notFound();
  const db = supabaseAdmin();
  const { data: c } = await db.from("compromissos").select("id, tipo, titulo, inicio, local, cancelado, escala_status, ensaio_para_id, culto_id, ministerio_id, cultos(paleta, roupa, referencias)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const { u, m } = await ministerioDoApp(c.ministerio_id);
  const ensaio = c.tipo === "ensaio";
  // Ensaio usa a escala e o repertório do culto dele
  const alvoId: string | null = ensaio ? c.ensaio_para_id : c.id;
  const { data: alvo } = ensaio && alvoId ? await db.from("compromissos").select("id, titulo, inicio, escala_status").eq("id", alvoId).maybeSingle() : { data: null };
  const publicada = !!alvoId && (alvo ?? c).escala_status === "publicada";
  const [lidera, { data: escalas }, ensaios, ordem, { data: respostas }, { data: esperados }] = await Promise.all([
    lideraMinisterio(u.pessoaId, c.ministerio_id),
    publicada ? db.from("escalas").select("id, pessoa_id, status, pessoas(nome), ministerio_funcoes(nome, ordem)").eq("compromisso_id", alvoId) : Promise.resolve({ data: [] }),
    ensaio ? Promise.resolve([]) : ensaiosDo(c.id),
    c.culto_id ? ordemDoCulto(c.culto_id) : Promise.resolve([]),
    ensaio ? db.from("ensaio_respostas").select("pessoa_id, vai").eq("compromisso_id", c.id) : Promise.resolve({ data: [] }),
    ensaio ? db.rpc("esperados_ensaio", { p_compromisso: c.id }) : Promise.resolve({ data: [] }),
  ]);
  type F = { nome: string; ordem: number };
  const equipe = (escalas ?? []).map((e) => ({ id: e.id, pessoaId: e.pessoa_id, status: e.status as string, nome: (e.pessoas as unknown as Pessoa).nome, funcao: e.ministerio_funcoes as unknown as F })).sort((a, b) => a.funcao.ordem - b.funcao.ordem);
  const vaiNoEnsaio = new Map((respostas ?? []).map((r) => [r.pessoa_id, r.vai]));
  const estado = (e: { pessoaId: string; status: string }) => (ensaio ? (vaiNoEnsaio.has(e.pessoaId) ? (vaiNoEnsaio.get(e.pessoaId) ? "confirmado" : "recusado") : "pendente") : e.status);
  const minhas = equipe.filter((e) => e.pessoaId === u.pessoaId);
  const futuro = Date.parse(c.inicio) > agoraMs() && !c.cancelado;
  const culto = c.cultos as unknown as { paleta: string[]; roupa: string | null; referencias: string[] } | null;
  const temRoupa = !!culto && (culto.paleta.length > 0 || !!culto.roupa);
  const esperado = ((esperados ?? []) as string[]).includes(u.pessoaId);
  const ministro = minhas.some((e) => e.status !== "recusado" && /^ministr/i.test(e.funcao.nome));
  const resposta = (s: string) => (s === "pendente" ? null : s === "confirmado");

  return (
    <>
      <Cabecalho titulo={m.nome} voltar="/app/escala">
        {lidera && <Acao href={`/painel/ministerios/${c.ministerio_id}/compromissos/${c.id}`} icone="painel" rotulo="Gerenciar no painel" tom="faixa" />}
      </Cabecalho>

      <section className="preto">
        <div className="flex items-center gap-3.5">
          <Dia data={c.inicio} grande claro />
          <div className="min-w-0 flex-1"><h2 className="!text-[22px]">{c.titulo}</h2><p className="mt-1 text-[13.5px]">{[quando(c.inicio), c.local].filter(Boolean).join(", ")}</p></div>
          {c.cancelado && <span className="etiqueta">Cancelado</span>}
        </div>
        {!ensaio && minhas.map((e) => (
          <div key={e.id} className="flex flex-col gap-4">
            <strong className="capa-grande-letra"><Icone nome={iconeServir(e.funcao.nome)} cheio />{e.funcao.nome}</strong>
            {futuro && <Responder largo acao={responderConvocacao} id={e.id} resposta={resposta(e.status)} />}
          </div>
        ))}
        {ensaio && esperado && futuro && <Responder largo acao={responderEnsaio} id={c.id} resposta={vaiNoEnsaio.get(u.pessoaId) ?? null} />}
      </section>

      {ensaio && alvo && <Link href={`/app/compromissos/${alvo.id}`} className="toque"><Dia data={alvo.inicio} /><div><strong>{alvo.titulo}</strong><small>{quando(alvo.inicio)}</small></div><Icone nome="ir" /></Link>}

      {temRoupa && (
        <section className="bloco">
          <h2>Roupa</h2>
          {culto.paleta.length > 0 && <div className="paleta" role="img" aria-label={`Cores: ${culto.paleta.join(", ")}`}>{culto.paleta.map((x) => <span key={x} style={{ background: x }} />)}</div>}
          {culto.roupa && <p className={culto.paleta.length ? "mt-3" : ""}>{culto.roupa}</p>}
          {culto.referencias.length > 0 && <p className="mt-3 flex gap-2">{culto.referencias.map((r, k) => <a key={r} href={r} target="_blank" rel="noreferrer" className="redondo claro" aria-label={`Referência ${k + 1}`}><Icone nome="abrir" /></a>)}</p>}
        </section>
      )}

      {ensaios.map((e) => {
        const minha = (e.ensaio_respostas as { pessoa_id: string; vai: boolean }[]).find((r) => r.pessoa_id === u.pessoaId);
        return (
          <div key={e.id} className="toque">
            <Link href={`/app/compromissos/${e.id}`} className="toque-meio flex items-center gap-[13px] [&>div:last-child]:min-w-0"><Dia data={e.inicio} /><div><strong>Ensaio</strong><small>{[quando(e.inicio), e.local].filter(Boolean).join(", ")}</small></div></Link>
            {minhas.some((x) => x.status !== "recusado") && Date.parse(e.inicio) > agoraMs() && <Responder acao={responderEnsaio} id={e.id} resposta={minha?.vai ?? null} />}
          </div>
        );
      })}

      {m.usa_repertorio && publicada && (
        <Repertorio compromissoId={alvoId} ministerioId={c.ministerio_id} edita={!ensaio && futuro && ministro} />
      )}

      {ordem.length > 0 && (
        <section className="bloco-app">
          <h2>Ordem do culto</h2>
          {ordem.map((o) => (
            <div key={o.id} className="toque">
              <time className="hora" dateTime={o.comeca}>{horaDe(o.comeca)}</time>
              <div>
                <strong>{o.titulo}</strong><small>{[`${o.duracao_min} min`, o.conduz].filter(Boolean).join(", ")}</small>
                {o.notas.filter((n) => n.ministerioId === c.ministerio_id).map((n) => <p key={n.ministerioId} className="mt-1.5">{n.texto}</p>)}
              </div>
            </div>
          ))}
        </section>
      )}

      {equipe.length > 0 && (
        <section className="bloco-app">
          <h2>Equipe</h2>
          {equipe.map((e) => (
            <div key={e.id} className="toque">
              <Avatar nome={e.nome} />
              <div><strong>{e.nome}</strong><small>{e.funcao.nome}</small></div>
              <Estado s={estado(e)} />
            </div>
          ))}
        </section>
      )}
    </>
  );
}
