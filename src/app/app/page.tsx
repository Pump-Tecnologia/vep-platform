import { eventoPassou } from "@/lib/datas";
import { Suspense } from "react";
import Link from "next/link";
import { Acao } from "@/components/acao";
import { LinhaAgenda } from "@/components/app/agenda";
import { AtivarPush } from "@/components/ativar-push";
import { Avatar } from "@/components/avatar";
import { Icone, type NomeIcone } from "@/components/icone";
import { Carregando, FaixaVazia } from "@/components/ui";
import { agendaDaPessoa } from "@/lib/app/agenda";
import { agoraMs, diaDe, diasAte, haQuanto, horaDe, nomeDoDia, semanaCheia } from "@/lib/app/datas";
import { eventosDoApp, programaDoEvento, type EventoApp, type Ingresso, type ItemPrograma } from "@/lib/app/eventos";
import { esperandoEquipe } from "@/lib/app/equipe";
import { naoLidas } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { celulasLideradas } from "@/lib/celulas/acesso";
import { corEvento } from "@/lib/evento-visual";
import { brl } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Programa } from "./eventos/[id]/partes";
import { quando } from "@/modulos/celulas/ui";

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
  const agora = agoraMs();
  const [novas, agenda, eventos] = await Promise.all([naoLidas(u.pessoaId), agendaDaPessoa(u.pessoaId), eventosDoApp(u.pessoaId)]);
  const evento = eventoNoAr(eventos, agora);
  const prox = agenda.find((i) => !i.longo && Date.parse(i.inicio) > agora);
  const total = evento?.inicio && evento.fim ? 1 - diasAte(evento.inicio, Date.parse(evento.fim)) : 0;
  const dia = prox && nomeDoDia(diaDe(prox.inicio), agora);
  const sobre = evento
    ? `${evento.nome}${total > 1 ? `, dia ${1 - diasAte(evento.inicio!, agora)} de ${total}` : ""}`
    : prox && `${dia === "Hoje" || dia === "Amanhã" ? dia : semanaCheia(diaDe(prox.inicio))}, ${horaDe(prox.inicio)}, ${prox.titulo}`;
  return (
    <header className="oi">
      <Link href="/app/perfil" aria-label="Perfil"><Avatar nome={u.nome} /></Link>
      <div><strong>Oi, {u.nome.split(" ")[0]}</strong>{sobre && <small>{sobre}</small>}</div>
      <span className="topo-app">
        <Acao href="/app/avisos" icone="lembretes" rotulo={novas ? `Avisos, ${novas} ${novas === 1 ? "novo" : "novos"}` : "Avisos"} tom="faixa" />
        {novas > 0 && <b aria-hidden>{novas > 9 ? "9+" : novas}</b>}
      </span>
    </header>
  );
}

/** Evento com ingresso acontecendo agora: a tela inicial vira ele. */
const eventoNoAr = (eventos: (EventoApp & { ingressos: Ingresso[] })[], agora: number) =>
  eventos.find((e) => e.ingressos.some((i) => i.status === "confirmada") && !!e.inicio && diasAte(e.inicio, agora) <= 0 && !eventoPassou(e, agora));

/** O que a pessoa precisa fazer agora, o próximo evento e a semana, juntando todos os módulos. */
async function Inicio() {
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const agora = agoraMs();
  const lidera = await celulasLideradas(u.pessoaId);
  const [agenda, eventos, equipe, { data: relatorios }, { count: acompanhar }, { data: recados }] = await Promise.all([
    agendaDaPessoa(u.pessoaId), eventosDoApp(u.pessoaId), esperandoEquipe(u),
    lidera.length
      ? db.from("encontros").select("id, inicio, celulas(nome, fuso)").in("celula_id", lidera).eq("status", "previsto").lte("inicio", new Date(agora).toISOString()).order("inicio")
      : Promise.resolve({ data: [] }),
    db.from("acompanhamentos").select("id", { count: "exact", head: true }).eq("responsavel_id", u.pessoaId).in("status", ["aberto", "em_andamento"]),
    db.rpc("mural", { p_pessoa: u.pessoaId, p_limite: 2 }),
  ]);
  const futuros = eventos.filter((e) => !eventoPassou(e, agora));
  const evento = eventoNoAr(eventos, agora) ?? futuros.find((e) => e.ingressos.length) ?? futuros[0];
  const noAr = !!evento && evento === eventoNoAr(eventos, agora);
  const { programa } = noAr ? await programaDoEvento(evento.id) : { programa: [] };
  const confirmar = agenda.filter((i) => i.pendente).length;
  const semAutorizacao = futuros.flatMap((e) => e.ingressos).filter((i) => i.menorSemAutorizacao).length;

  const fila: { icone: NomeIcone; titulo: string; detalhe?: string; n?: number; href: string }[] = [];
  const devendo = new Map<string, { nome: string; valor: number }>();
  for (const e of futuros) for (const i of e.ingressos) if (i.status === "pendente") devendo.set(i.pedido_id, { nome: e.nome, valor: (devendo.get(i.pedido_id)?.valor ?? 0) + i.valor_centavos });
  for (const [id, d] of devendo) fila.push({ icone: "ir", titulo: `Falta pagar ${brl(d.valor).replace(/,00$/, "")}`, detalhe: d.nome, href: `/pedido/${id}?app=1` });
  if (confirmar) fila.push({ icone: "agenda", titulo: "Confirmar escala", detalhe: agenda.find((i) => i.pendente)?.titulo, n: confirmar, href: "/app/escala" });
  for (const r of relatorios ?? []) {
    const c = r.celulas as unknown as { nome: string; fuso: string };
    fila.push({ icone: "texto", titulo: "Enviar relatório", detalhe: `${c.nome}, ${quando(r.inicio, c.fuso)}`, href: `/app/celula/relatorio/${r.id}` });
  }
  if (acompanhar) fila.push({ icone: "telefone", titulo: "Pessoas pra ligar", n: acompanhar, href: "/app/celula/acompanhamentos" });
  if (semAutorizacao) fila.push({ icone: "alerta", titulo: "Falta autorizar o menor", detalhe: evento?.nome, n: semAutorizacao, href: `/app/eventos/${evento?.id}` });
  if (equipe) fila.push({ icone: "lider", titulo: "Pedidos pra responder", n: equipe, href: "/app/equipe/pedidos" });

  const semana = agenda.filter((i) => i.area !== "evento" && Date.parse(i.inicio) < agora + 8 * 864e5).slice(0, 4);
  const meu = evento?.ingressos.find((i) => i.status === "confirmada");
  return (
    <>
      {evento ? <Numerao e={evento} agora={agora} programa={programa} /> : agenda[0] && (
        <div className="numerao"><strong className="menor">{horaDe(agenda[0].inicio)}</strong><span>{nomeDoDia(diaDe(agenda[0].inicio), agora).split(",")[0].toLowerCase()}<br />{agenda[0].titulo}</span></div>
      )}
      <AtivarPush />
      {(fila.length > 0 || meu) && (
        <div className="pilulas-app">
          {noAr && meu && <MeuLugar i={meu} evento={evento!.id} agora={agora} preta />}
          {fila.map((f, k) => (
            <Link key={f.titulo + f.href} href={f.href} className={`pilula ${k || noAr ? "" : "preta"}`}>
              <span><strong>{f.titulo}</strong>{f.detalhe && <small>{f.detalhe}</small>}</span>
              <span>{f.n && f.n > 1 ? f.n : <Icone nome={f.icone} />}</span>
            </Link>
          ))}
          {!noAr && meu && <MeuLugar i={meu} evento={evento!.id} agora={agora} preta={!fila.length} />}
        </div>
      )}
      {programa.length > 0 && <div data-espaco="evento" style={corEvento(evento!.cor)}><Programa itens={programa} agora={agora} curto /></div>}
      {semana.length > 0 && (
        <section className="bloco-app">
          <h2>Esta semana</h2>
          <div className="agenda">{semana.map((i) => <LinhaAgenda key={i.chave} i={i} comDia />)}</div>
        </section>
      )}
      {!!recados?.length && (
        <section className="bloco-app">
          <h2>Mural</h2>
          {(recados as { id: string; titulo: string; texto: string; de: string; publicado_em: string }[]).map((r) => (
            <Link key={r.id} href={`/app/avisos#${r.id}`} className="recado">
              <header><span>{r.de}</span><span>{haQuanto(r.publicado_em, agora)}</span></header>
              <h3>{r.titulo}</h3>
              <p className="line-clamp-2">{r.texto}</p>
            </Link>
          ))}
        </section>
      )}
    </>
  );
}

/** Quanto falta pro evento. Durante ele, quantos momentos ainda tem hoje. */
function Numerao({ e, agora, programa }: { e: EventoApp; agora: number; programa: ItemPrograma[] }) {
  if (!e.inicio) return null;
  const dias = diasAte(e.inicio, agora);
  const hoje = programa.filter((p) => diaDe(p.inicio) === diaDe(agora) && Date.parse(p.fim ?? p.inicio) >= agora).length;
  return (
    <Link href={`/app/eventos/${e.id}`} className="numerao" data-espaco="evento" style={corEvento(e.cor)}>
      {dias > 0 ? <><strong>{dias}</strong><span>{dias === 1 ? "dia pro" : "dias pro"}<br />{e.nome}</span></>
        : hoje > 0 ? <><strong>{hoje}</strong><span>{hoje === 1 ? "momento" : "momentos"}<br />ainda hoje</span></>
        : <><strong className="menor">Hoje</strong><span>{e.nome}</span></>}
    </Link>
  );
}

/** Quarto e ônibus da pessoa. O toque abre o ingresso com o QR. */
function MeuLugar({ i, evento, agora, preta }: { i: Ingresso; evento: string; agora: number; preta?: boolean }) {
  const lugar = [i.quarto && `Quarto ${i.quarto.nome}`, i.onibus?.nome].filter(Boolean).join(", ");
  return (
    <Link href={`/app/eventos/${evento}`} className={`pilula ${preta ? "preta" : ""}`}>
      <span><strong>{lugar || "Seu ingresso"}</strong>{i.onibus?.saida_em && Date.parse(i.onibus.saida_em) > agora && <small>Saída {horaDe(i.onibus.saida_em)}, {i.onibus.local}</small>}</span>
      <span><Icone nome="camera" /></span>
    </Link>
  );
}
