import { Suspense } from "react";
import Link from "next/link";
import { Acao } from "@/components/acao";
import { LinhaAgenda } from "@/components/app/agenda";
import { AtivarPush } from "@/components/ativar-push";
import { Icone, type NomeIcone } from "@/components/icone";
import { Cabecalho, Carregando, FaixaVazia, type EspacoId } from "@/components/ui";
import { agendaDaPessoa } from "@/lib/app/agenda";
import { agoraMs, diasAte, haQuanto, horaDe, periodo } from "@/lib/app/datas";
import { eventosDoApp, programaDoEvento, type EventoApp, type Ingresso } from "@/lib/app/eventos";
import { esperandoEquipe } from "@/lib/app/equipe";
import { naoLidas } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { celulasLideradas } from "@/lib/celulas/acesso";
import { corEvento, iconeEvento } from "@/lib/evento-visual";
import { supabaseAdmin } from "@/lib/supabase/admin";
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
  const novas = await naoLidas(u.pessoaId);
  return (
    <Cabecalho titulo={`Olá, ${u.nome.split(" ")[0]}`} arte="igreja">
      <span className="topo-app">
        <Acao href="/app/avisos" icone="sino" rotulo={novas ? `Avisos, ${novas} ${novas === 1 ? "novo" : "novos"}` : "Avisos"} tom="faixa" />
        {novas > 0 && <b aria-hidden>{novas > 9 ? "9+" : novas}</b>}
      </span>
      <Acao href="/app/perfil" icone="perfil" rotulo="Perfil" tom="faixa" />
    </Cabecalho>
  );
}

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
  const futuros = eventos.filter((e) => Date.parse(e.fim) > agora);
  const evento = futuros.find((e) => e.ingressos.length) ?? futuros[0];
  const confirmar = agenda.filter((i) => i.pendente).length;
  const semAutorizacao = futuros.flatMap((e) => e.ingressos).filter((i) => i.menorSemAutorizacao).length;

  const fila: { icone: NomeIcone; area: EspacoId | "evento"; titulo: string; detalhe?: string; n?: number; href: string }[] = [];
  if (confirmar) fila.push({ icone: "ministerios", area: "ministerios", titulo: "Confirmar escala", detalhe: agenda.find((i) => i.pendente)?.titulo, n: confirmar, href: "/app/escala" });
  for (const r of relatorios ?? []) {
    const c = r.celulas as unknown as { nome: string; fuso: string };
    fila.push({ icone: "texto", area: "celulas", titulo: "Enviar relatório", detalhe: `${c.nome}, ${quando(r.inicio, c.fuso)}`, href: `/app/celula/relatorio/${r.id}` });
  }
  if (acompanhar) fila.push({ icone: "telefone", area: "celulas", titulo: "Pessoas pra ligar", n: acompanhar, href: "/app/celula/acompanhamentos" });
  if (semAutorizacao) fila.push({ icone: "alerta", area: "evento", titulo: "Falta autorizar o menor", detalhe: evento?.nome, n: semAutorizacao, href: `/app/eventos/${evento?.id}` });
  if (equipe) fila.push({ icone: "lider", area: "igreja", titulo: "Pedidos pra responder", n: equipe, href: "/app/equipe/pedidos" });

  const semana = agenda.filter((i) => i.area !== "evento" && Date.parse(i.inicio) < agora + 8 * 864e5).slice(0, 4);
  return (
    <>
      <AtivarPush />
      {fila.length > 0 && (
        <ul className="fila">
          {fila.map((f) => (
            <li key={f.titulo + f.href}>
              <Link href={f.href} data-espaco={f.area}>
                <span className="ladrilho"><Icone nome={f.icone} cheio /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{f.titulo}</span>
                  {f.detalhe && <span className="block truncate text-sm text-suave">{f.detalhe}</span>}
                </span>
                {f.n ? <strong>{f.n}</strong> : <Icone nome="ir" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {evento && <Destaque e={evento} agora={agora} />}
      {semana.length > 0 && (
        <section className="bloco-app">
          <h2>Sua semana</h2>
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

/** Próximo evento. Durante ele, vira "o que está rolando agora". */
async function Destaque({ e, agora }: { e: EventoApp & { ingressos: Ingresso[] }; agora: number }) {
  const rolando = Date.parse(e.inicio) <= agora;
  const { programa } = rolando ? await programaDoEvento(e.id) : { programa: [] };
  const seguinte = programa.find((p) => Date.parse(p.inicio) > agora);
  const atual = programa.filter((p) => Date.parse(p.inicio) <= agora).at(-1);
  const dias = diasAte(e.inicio, agora);
  const tem = e.ingressos.length > 0;
  const pendente = e.ingressos.some((i) => i.status === "pendente");
  const titulo = !rolando ? (dias > 1 ? `${dias} dias` : dias === 1 ? "Amanhã" : "É hoje") : atual && (!atual.fim || Date.parse(atual.fim) > agora) ? atual.titulo : "Agora";
  const sobre = rolando
    ? seguinte && `${horaDe(seguinte.inicio)}, ${seguinte.titulo}`
    : pendente ? "Pagamento pendente" : tem ? `${periodo(e.inicio, e.fim)}${e.ingressos.length > 1 ? `, ${e.ingressos.length} ingressos` : ""}` : `${periodo(e.inicio, e.fim)}${e.tem_inscricao === false ? "" : ", inscrições abertas"}`;
  return (
    <Link href={`/app/eventos/${e.id}`} className="destaque" data-espaco="evento" style={corEvento(e.cor)}>
      <Icone nome={iconeEvento(e.icone)} cheio />
      <strong>{titulo}</strong>
      <span className="destaque-nome">{e.nome}</span>
      {sobre && <span className="destaque-sobre">{sobre}</span>}
      <span className="destaque-ir"><Icone nome={tem && !pendente ? "camera" : "ir"} /></span>
    </Link>
  );
}
