import { Suspense } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Acao } from "@/components/acao";
import { LinhaAgenda } from "@/components/app/agenda";
import { Atalhos, CapaEvento, Capinha } from "@/components/app/capa";
import { reais } from "@/components/app/lotes";
import { AtivarPush } from "@/components/ativar-push";
import { Avatar } from "@/components/avatar";
import { Icone, type NomeIcone } from "@/components/icone";
import { Carregando, FaixaVazia } from "@/components/ui";
import { agendaDaPessoa, type ItemAgenda } from "@/lib/app/agenda";
import { agoraMs, diaDe, haQuanto, horaDe, semanaCheia } from "@/lib/app/datas";
import { eventosDoApp, modoEvento, programaDoEvento, type EventoApp, type Ingresso } from "@/lib/app/eventos";
import { esperandoEquipe } from "@/lib/app/equipe";
import { naoLidas } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { celulasLideradas } from "@/lib/celulas/acesso";
import { eventoPassou } from "@/lib/datas";
import { corEvento } from "@/lib/evento-visual";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { quando } from "@/modulos/celulas/ui";
import { Ingressos, ModoEvento, Programa } from "./eventos/[id]/partes";

export default function InicioPage() {
  return (
    <>
      <Suspense fallback={<FaixaVazia />}><Topo /></Suspense>
      <Suspense fallback={<Carregando />}><Inicio /></Suspense>
    </>
  );
}

async function Topo() {
  const u = await exigirLogin();
  const [novas, modo] = await Promise.all([naoLidas(u.pessoaId), modoEvento(u.pessoaId)]);
  return (
    <header className="oi">
      <Link href="/app/perfil" aria-label="Perfil"><Avatar nome={u.nome} /></Link>
      <strong>Oi, {u.nome.split(" ")[0]}</strong>
      {modo && <ModoEvento evento={modo.eventoId} ligado />}
      <span className="topo-app">
        <Acao href="/app/avisos" icone="lembretes" rotulo={novas ? `Avisos, ${novas} ${novas === 1 ? "novo" : "novos"}` : "Avisos"} tom="faixa" />
        {novas > 0 && <b aria-hidden>{novas > 9 ? "9+" : novas}</b>}
      </span>
    </header>
  );
}

type EventoComIngresso = EventoApp & { ingressos: Ingresso[] };

/** O próximo evento, o que a pessoa precisa responder, a célula, a aula e o mural. No Modo Evento, só o evento. */
async function Inicio() {
  const u = await exigirLogin();
  const [eventos, modo] = await Promise.all([eventosDoApp(u.pessoaId), modoEvento(u.pessoaId)]);
  const noEvento = modo && eventos.find((e) => e.id === modo.eventoId);
  if (noEvento) return <DentroDoEvento e={noEvento} pessoaId={u.pessoaId} />;

  const db = supabaseAdmin();
  const agora = agoraMs();
  const lidera = await celulasLideradas(u.pessoaId);
  const [agenda, equipe, { data: relatorios }, { count: acompanhar }] = await Promise.all([
    agendaDaPessoa(u.pessoaId), esperandoEquipe(u),
    lidera.length
      ? db.from("encontros").select("id, inicio, celulas(nome, fuso)").in("celula_id", lidera).eq("status", "previsto").lte("inicio", new Date(agora).toISOString()).order("inicio")
      : Promise.resolve({ data: [] }),
    db.from("acompanhamentos").select("id", { count: "exact", head: true }).eq("responsavel_id", u.pessoaId).in("status", ["aberto", "em_andamento"]),
  ]);
  const futuros = eventos.filter((e) => !eventoPassou(e, agora));
  const evento = futuros.find((e) => e.ingressos.length) ?? futuros[0];
  const semAutorizacao = futuros.find((e) => e.ingressos.some((i) => i.menorSemAutorizacao));

  const fila: { icone: NomeIcone; titulo: string; detalhe?: string; n?: number; href: string }[] = [];
  const devendo = new Map<string, { nome: string; valor: number }>();
  for (const e of futuros) for (const i of e.ingressos) if (i.status === "pendente") devendo.set(i.pedido_id, { nome: e.nome, valor: (devendo.get(i.pedido_id)?.valor ?? 0) + i.valor_centavos });
  for (const [id, d] of devendo) fila.push({ icone: "ingresso", titulo: `Pagar ${reais(d.valor)}`, detalhe: d.nome, href: `/pedido/${id}?app=1` });
  for (const r of relatorios ?? []) {
    const c = r.celulas as unknown as { nome: string; fuso: string };
    fila.push({ icone: "texto", titulo: "Enviar relatório", detalhe: `${c.nome}, ${quando(r.inicio, c.fuso)}`, href: `/app/celula/relatorio/${r.id}` });
  }
  if (acompanhar) fila.push({ icone: "telefone", titulo: "Pessoas pra ligar", n: acompanhar, href: "/app/celula/acompanhamentos" });
  if (semAutorizacao) fila.push({ icone: "alerta", titulo: "Falta autorizar o menor", detalhe: semAutorizacao.nome, href: `/app/eventos/${semAutorizacao.id}` });
  if (equipe) fila.push({ icone: "lider", titulo: "Pedidos pra responder", n: equipe, href: "/app/equipe/pedidos" });

  const escalas = agenda.filter((i) => i.pendente);
  const proximo = (area: ItemAgenda["area"]) => agenda.find((i) => i.area === area && Date.parse(i.inicio) > agora - 2 * 36e5);
  const pares = [proximo("celulas"), proximo("escola")].filter((i) => !!i);
  const semana = agenda.filter((i) => i.area !== "evento" && !i.pendente && !pares.includes(i) && Date.parse(i.inicio) < agora + 8 * 864e5).slice(0, 3);
  return (
    <>
      {evento && (
        <CapaEvento e={evento} href={`/app/eventos/${evento.id}`}>
          <div className="lado-a-lado">
            {evento.ingressos.some((i) => i.status === "confirmada") && <span className="etiqueta"><Icone nome="salvar" />Inscrito</span>}
            <span className="redondo ml-auto"><Icone nome={evento.ingressos.some((i) => i.status === "confirmada") ? "camera" : "ir"} /></span>
          </div>
        </CapaEvento>
      )}
      <AtivarPush />
      {fila.map((f) => (
        <Link key={f.titulo + f.href} href={f.href} className="toque">
          <span className="ladrilho"><Icone nome={f.icone} cheio /></span>
          <div><strong>{f.titulo}</strong>{f.detalhe && <small>{f.detalhe}</small>}</div>
          {f.n ? <b className="quanto">{f.n}</b> : <span className="redondo"><Icone nome="ir" /></span>}
        </Link>
      ))}
      {escalas.slice(0, 3).map((i) => <LinhaAgenda key={i.chave} i={i} comDia />)}
      {escalas.length > 3 && <Link href="/app/escala" className="toque"><span className="ladrilho"><Icone nome="escala" cheio /></span><div><strong>Mais escalas pra responder</strong></div><b className="quanto">{escalas.length - 3}</b></Link>}
      {pares.length > 0 && (
        <div className="capinhas">
          {pares.map((i) => <Capinha key={i.chave} href={i.href!} cor={i.cor} imagem={i.imagem} titulo={i.titulo} sobre={`${semanaCheia(diaDe(i.inicio))}, ${horaDe(i.inicio)}`} />)}
        </div>
      )}
      {semana.length > 0 && (
        <section className="bloco-app">
          <h2>Esta semana</h2>
          {semana.map((i) => <LinhaAgenda key={i.chave} i={i} comDia />)}
        </section>
      )}
      <Mural pessoaId={u.pessoaId} agora={agora} />
    </>
  );
}

/** Modo Evento: o ingresso, o que está rolando e os atalhos, sem o resto do app. */
async function DentroDoEvento({ e, pessoaId }: { e: EventoComIngresso; pessoaId: string }) {
  const agora = agoraMs();
  const { programa, infos } = await programaDoEvento(e.id);
  const confirmados = e.ingressos.filter((i) => i.status === "confirmada");
  const qrs = await Promise.all(confirmados.map((i) => QRCode.toString(i.codigo, { type: "svg", margin: 0, errorCorrectionLevel: "M" })));
  const tela = `/app/eventos/${e.id}`;
  const resta = programa.some((p) => Date.parse(p.fim ?? p.inicio) > agora);
  return (
    <div className="partes" data-espaco="evento" style={corEvento(e.cor)}>
      <CapaEvento e={e}>
        <Ingressos lista={confirmados.map((i, k) => ({ id: i.id, nome: i.nome, sobre: [i.lote ?? i.tipo, i.alojamento].filter(Boolean).join(", "), qr: qrs[k], entrou: i.entrou }))} />
      </CapaEvento>
      {resta && <Programa itens={programa} agora={agora} curto />}
      <Atalhos itens={[
        ...(programa.length ? [{ href: `${tela}#cronograma`, nome: "Cronograma", icone: "programacao" as const }] : []),
        ...(infos.some((i) => i.tipo === "levar") ? [{ href: `${tela}#levar`, nome: "O que levar", icone: "mochila" as const }] : []),
        ...(e.local ? [{ href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.local)}`, nome: "Como chegar", icone: "local" as const, externo: true }] : []),
        ...(infos.some((i) => i.tipo !== "levar") ? [{ href: `${tela}#informacoes`, nome: "Informações", icone: "informacoes" as const }] : []),
      ]} />
      <Mural pessoaId={pessoaId} agora={agora} />
    </div>
  );
}

async function Mural({ pessoaId, agora }: { pessoaId: string; agora: number }) {
  const { data } = await supabaseAdmin().rpc("mural", { p_pessoa: pessoaId, p_limite: 2 });
  const recados = (data ?? []) as { id: string; titulo: string; texto: string; de: string; publicado_em: string }[];
  if (!recados.length) return null;
  return (
    <section className="bloco-app">
      <h2>Mural</h2>
      {recados.map((r) => (
        <Link key={r.id} href={`/app/avisos#${r.id}`} className="recado">
          <header><span>{r.de}</span><span>{haQuanto(r.publicado_em, agora)}</span></header>
          <h3>{r.titulo}</h3>
          <p className="line-clamp-2">{r.texto}</p>
        </Link>
      ))}
    </section>
  );
}
