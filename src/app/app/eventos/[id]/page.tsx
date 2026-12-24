import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bilhetes, qrDosIngressos } from "@/lib/app/bilhetes";
import { Acao } from "@/components/acao";
import { Atalhos, CapaEvento, type AtalhoApp } from "@/components/app/capa";
import { Compartilhar } from "@/components/app/compartilhar";
import { Lotes, Precos, precosPorIdade } from "@/components/app/lotes";
import { GuardarTela } from "@/components/app/offline";
import { Tela } from "@/components/app/tela";
import { Icone } from "@/components/icone";
import { Carregando } from "@/components/ui";
import { agoraMs, diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import { antesDeComprar, eventoDoApp, modoEvento, programaDoEvento, type Informacao } from "@/lib/app/eventos";
import { exigirLogin } from "@/lib/auth";
import { eventoPassou } from "@/lib/datas";
import { quemComprou } from "@/lib/evento-compras";
import { linkWhats } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Ingressos, ListaLevar, ModoEvento, NaMala, Partes, Programa, type Parte } from "./partes";

export const metadata = { title: "Evento" };

export default function EventoPage({ params }: PageProps<"/app/eventos/[id]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Evento id={p.id} />)}</Suspense>;
}

/** Tudo do evento numa página só, de propósito: guardada uma vez, funciona inteira sem sinal. Cada atalho mostra uma parte. */
async function Evento({ id }: { id: string }) {
  const u = await exigirLogin();
  const e = await eventoDoApp(u.pessoaId, id);
  if (!e) notFound();
  const agora = agoraMs();
  const vende = e.tem_inscricao !== false && e.status === "publicado" && !eventoPassou(e, agora);
  const [{ programa, infos }, venda, { count: produtos }, modo, gente] = await Promise.all([
    programaDoEvento(e.id),
    vende ? antesDeComprar(e.slug) : null,
    supabaseAdmin().from("produtos").select("id", { count: "exact", head: true }).eq("evento_id", e.id).eq("ativo", true),
    modoEvento(u.pessoaId),
    vende ? quemComprou(u, e.id) : null,
  ]);
  const confirmados = e.ingressos.filter((i) => i.status === "confirmada");
  const semAutorizacao = e.ingressos.filter((i) => i.menorSemAutorizacao);
  const qrs = await qrDosIngressos(confirmados);
  const aberto = !!venda?.lotes.some((l) => l.situacao === "atual");
  const no = modo?.eventoId === e.id;
  const pertoDoEvento = confirmados.length > 0 && !!e.inicio && !eventoPassou(e, agora) && Date.parse(e.inicio) - agora < 864e5;
  const maisGente = e.ingressos.length > 0 && aberto;

  const precos = precosPorIdade(venda?.lotes ?? []);
  const levar = infos.filter((i) => i.tipo === "levar");
  const contatos = infos.filter((i) => i.tipo === "contato");
  // Quem não tem lista de levar fica com o contato no lugar, pra grade ter sempre o mesmo desenho
  const contatoFora = !levar.length && contatos.length > 0;
  const geral = infos.filter((i) => i.tipo !== "levar" && (i.tipo !== "contato" || !contatoFora)).sort((a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo));
  const saidas = confirmados.filter((i) => i.onibus?.saida_em);

  const partes: Parte[] = [
    programa.length > 0 && { id: "cronograma", titulo: "Cronograma", conteudo: <Programa itens={programa} agora={agora} /> },
    levar.length > 0 && { id: "levar", titulo: "O que levar", conteudo: <ListaLevar evento={e.id} itens={levar} /> },
    (geral.length > 0 || precos.length > 0 || maisGente || !!produtos || !!e.descricao || saidas.length > 0) && {
      id: "informacoes", titulo: "Informações",
      conteudo: (
        <div className="toques">
          {e.descricao && <p className="bloco whitespace-pre-line">{e.descricao}</p>}
          {precos.length > 0 && <Precos precos={precos} />}
          {saidas.map((i) => <div key={i.id} className="toque"><span className="hora">{horaDe(i.onibus!.saida_em!)}</span><div><strong>Saída</strong><small>{i.onibus!.local}</small></div></div>)}
          {geral.map((i) => <Info key={i.id} i={i} />)}
          {maisGente && <Link href={`/app/eventos/${e.id}/inscricao`} className="toque"><span className="ladrilho"><Icone nome="pessoaMais" cheio /></span><div><strong>Inscrever mais alguém</strong></div><span className="redondo"><Icone nome="mais" /></span></Link>}
          {!!produtos && <Link href={`/app/loja?evento=${e.id}`} className="toque"><span className="ladrilho"><Icone nome="loja" cheio /></span><div><strong>Loja do evento</strong></div><Icone nome="ir" /></Link>}
        </div>
      ),
    },
    contatoFora && { id: "contato", titulo: "Contato", conteudo: <div className="toques">{contatos.map((i) => <Info key={i.id} i={i} />)}</div> },
  ].filter((p) => !!p);
  const tem = (id: string) => partes.some((p) => p.id === id);
  const vou = e.ingressos.length > 0;
  const chegada = vou && !eventoPassou(e, agora) ? programa.find((p) => /^(check-?in|chegada)/i.test(p.titulo) && Date.parse(p.inicio) > agora) : undefined;
  // Quem ainda não comprou vê primeiro o que está incluído. Dois lugares pra dormir viram "Barraca ou quarto".
  const incluido: AtalhoApp[] = vou || !aberto ? [] : [
    e.tem_hospedagem && e.alojamentos.length > 1 && { href: `/app/eventos/${e.id}/inscricao`, nome: "Barraca", icone: "barraca" as const, nota: "ou quarto" },
    e.tem_hospedagem && e.alojamentos.length === 1 && { href: `/app/eventos/${e.id}/inscricao`, nome: "Alojamento", icone: e.alojamentos[0] === "barraca" ? "barraca" as const : "quartos" as const, nota: "no local" },
    programa.some((p) => p.tipo === "refeicao") && { href: "#cronograma", nome: "Refeições", icone: "refeicao" as const, nota: "inclusas" },
  ].filter((a) => !!a);
  const atalhos: AtalhoApp[] = [
    ...incluido,
    tem("cronograma") && { href: "#cronograma", nome: "Cronograma", icone: "programacao" as const },
    tem("levar") && { href: "#levar", nome: "O que levar", icone: "mochila" as const, nota: vou && <NaMala evento={e.id} ids={levar.map((i) => i.id)} /> },
    e.local && { href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.local)}`, nome: "Como chegar", icone: "local" as const, externo: true },
    tem("informacoes") && { href: "#informacoes", nome: "Informações", icone: "informacoes" as const },
    tem("contato") && { href: "#contato", nome: "Contato", icone: "conversa" as const },
    gente && { href: `/app/eventos/${e.id}/quem`, nome: "Quem vai", icone: "pessoas" as const },
  ].filter((a) => !!a);

  return (
    <Tela area="evento" cor={e.cor}>
      {confirmados.length > 0 && <GuardarTela />}
      <Partes partes={partes}>
        <header className="faixa">
          <div className="faixa-topo !pl-0">
            <Acao href="/app/eventos" icone="voltar" rotulo="Voltar" tom="faixa" />
            <h1 className="sr-only">{e.nome}</h1>
            <div className="faixa-acoes ml-auto">
              {no || pertoDoEvento ? <ModoEvento evento={e.id} ligado={no} /> : <Compartilhar titulo={e.nome} caminho={`/e/${e.slug}`} />}
            </div>
          </div>
        </header>
        <CapaEvento e={e} baixa={!e.ingressos.length}>
          {e.ingressos.length > 0
            ? <Ingressos lista={bilhetes(e.ingressos, qrs)} />
            : aberto && <Link href={`/app/eventos/${e.id}/inscricao`} className="pilula"><span>Garantir vaga</span><span><Icone nome="ir" /></span></Link>}
        </CapaEvento>
        {semAutorizacao.map((i) => <div key={i.id} className="toque"><span className="ladrilho"><Icone nome="alerta" cheio /></span><div><strong>{i.nome}</strong><small>Falta a autorização do responsável</small></div></div>)}
        {!e.ingressos.length && venda && <Lotes lotes={venda.lotes} />}
        <Atalhos itens={atalhos} />
        {chegada && <a href="#cronograma" className="toque"><span className="ladrilho"><Icone nome="comunicados" cheio /></span><div><strong>{chegada.titulo}, {horaDe(chegada.inicio)}</strong><small>{semanaCheia(diaDe(chegada.inicio))}</small></div></a>}
      </Partes>
    </Tela>
  );
}

const ORDEM: Informacao["tipo"][] = ["util", "regra", "arquivo", "contato"];
const ICONE_INFO = { util: "informacoes", levar: "mochila", regra: "regra", contato: "whatsapp", arquivo: "arquivo" } as const;

function Info({ i }: { i: Informacao }) {
  const href = i.tipo === "contato" && i.telefone ? linkWhats(i.telefone) : i.url;
  const dentro = <><span className="ladrilho"><Icone nome={ICONE_INFO[i.tipo]} cheio /></span><div><strong>{i.titulo}</strong>{i.texto && <small className="!whitespace-pre-line">{i.texto}</small>}</div></>;
  return href ? <a href={href} target="_blank" rel="noreferrer" className="toque">{dentro}<Icone nome={i.tipo === "contato" ? "ir" : "abrir"} /></a> : <div className="toque">{dentro}</div>;
}
