import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Acao } from "@/components/acao";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Carregando } from "@/components/ui";
import { diaDe, diaPorExtenso, hojeBR } from "@/lib/datas";
import { eventoDoPainel } from "@/lib/evento-painel";
import { brl, dataHora, FORMA } from "@/lib/format";
import { totalVagas } from "@/lib/pendencias";
import { ocupacaoDoEvento } from "@/lib/quartos";
import { rosterDoEvento, type ItemRoster } from "@/lib/roster";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Curva } from "@/modulos/eventos/curva";
import { informacoesDo, programacaoDo } from "@/modulos/eventos/dados";
import { Equipe } from "@/modulos/eventos/equipe";
import { Informacoes } from "@/modulos/eventos/informacoes";
import { Lembrar } from "@/modulos/eventos/lembrar";
import { MapaDeLugares, type Mapa } from "@/modulos/eventos/mapa";
import type { ItemProgramacao } from "@/modulos/eventos/programacao";
import { tarefasDe } from "@/modulos/tarefas/dados";
import { ListaTarefas } from "@/modulos/tarefas/lista";

export const metadata = { title: "Central do evento" };

export default function CentralPage({ params }: PageProps<"/painel/eventos/[id]">) {
  return <Suspense fallback={<Carregando />}><Central params={params} /></Suspense>;
}

async function Central({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { evento, p } = await eventoDoPainel(id, ["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"]);
  // Quem só opera (balcão ou portaria) cai direto na tela dele
  if (!p(["eventos.ver", "eventos.editar"])) redirect(evento.tem_inscricao ? `/painel/eventos/${id}/${p("eventos.checkin") ? "checkin" : "balcao"}` : "/painel/eventos");
  const edita = p("eventos.editar");
  const dinheiro = p("financeiro.ver");
  const [tarefas, { data: equipe }, infos, programacao, itens] = await Promise.all([
    tarefasDe("evento_id", id),
    supabaseAdmin().from("evento_equipe").select("papel, pessoas(id, nome, telefone)").eq("evento_id", id).order("created_at"),
    informacoesDo(id),
    programacaoDo(id),
    evento.tem_inscricao ? rosterDoEvento(id) : [],
  ]);
  const mapas = evento.tem_inscricao ? await mapasDo(evento, itens, edita) : [];
  const agora = <Agora id={id} edita={edita} itens={programacao} />;
  const lista = <ListaTarefas tarefas={tarefas} alvo={{ evento_id: id }} hoje={hojeBR()} edita={edita} />;
  const confirmados = evento.tem_inscricao && <Confirmados id={id} itens={itens} />;
  return (
    <>
      {evento.tem_inscricao && <Avisos id={id} itens={itens} dinheiro={dinheiro} />}
      {mapas.length > 0
        ? <MapaDeLugares mapas={mapas} palco={palcoDe(programacao)}>{confirmados}</MapaDeLugares>
        : <div className="central"><div>{agora}</div><div>{confirmados}{lista}</div></div>}
      <div className="grade-3 iguais">
        {evento.tem_inscricao && <Dinheiro id={id} dinheiro={dinheiro} lembra={p(["eventos.editar", "financeiro.baixar"])} abrePedido={p(["financeiro.ver", "eventos.vender"])} />}
        {mapas.length > 0 && lista}
      </div>
      <div className="grade-3">
        {mapas.length > 0 && agora}
        <Equipe eventoId={id} edita={edita} equipe={(equipe ?? []).map((e) => ({ ...(e.pessoas as unknown as { id: string; nome: string; telefone: string | null }), papel: e.papel }))} />
        <Informacoes eventoId={id} tipo="arquivo" itens={infos.filter((i) => i.tipo === "arquivo")} edita={edita} />
      </div>
    </>
  );
}

const DIA = 864e5;

/** Lugar onde a programação mais acontece. */
function palcoDe(itens: ItemProgramacao[]) {
  const conta = new Map<string, number>();
  for (const i of itens) if (i.tipo === "programacao" && i.local) conta.set(i.local, (conta.get(i.local) ?? 0) + 1);
  const palco = [...conta].sort((a, b) => b[1] - a[1])[0]?.[0];
  return palco && palco.length <= 24 ? palco : undefined;
}

const SEXO = { M: "Masculino", F: "Feminino" } as const;

async function mapasDo(evento: { id: string; tem_hospedagem: boolean; tem_onibus: boolean }, itens: ItemRoster[], edita: boolean): Promise<Mapa[]> {
  const base = `/painel/eventos/${evento.id}`;
  const ativos = itens.filter((i) => i.status !== "cancelada");
  const [ocupacao, { data: onibus }] = await Promise.all([
    evento.tem_hospedagem ? ocupacaoDoEvento(evento.id) : null,
    supabaseAdmin().from("onibus").select("id, nome, cidade_saida, local_saida, saida_em, capacidade").eq("evento_id", evento.id).order("saida_em").order("nome"),
  ]);
  const onibusDe = new Map(ativos.map((i) => [i.id, i.onibus]));
  const mapas: Mapa[] = [];
  if (ocupacao?.quartos.length) {
    mapas.push({
      id: "quartos", nome: "Quartos", um: "Quarto", sem: ocupacao.sem_quarto.length, href: edita ? `${base}/quartos` : undefined,
      lugares: ocupacao.quartos.map((q) => {
        const vao = [...new Set(q.ocupantes.map((o) => onibusDe.get(o.inscricao_id)).filter(Boolean))];
        return {
          id: q.id, nome: q.nome, capacidade: q.capacidade, lado: q.sexo, pessoas: q.ocupantes.map((o) => ({ nome: o.nome, pago: o.status === "confirmada" })),
          detalhes: [["Quem", q.reservado_equipe ? "Equipe" : q.sexo ? SEXO[q.sexo] : "Misto"], ...(q.bloco ? [["Bloco", q.bloco.replace(/^bloco /i, "")]] : []), ...(vao.length ? [["Transporte", vao.join(", ")]] : [])] as [string, string][],
        };
      }),
    });
  }
  if (evento.tem_onibus && onibus?.length) {
    mapas.push({
      // Sem ônibus é escolha da pessoa (vai por conta própria), não é pendência
      id: "onibus", nome: "Ônibus", um: "Ônibus", sem: 0, href: `${base}/logistica`,
      lugares: onibus.map((o) => ({
        id: o.id, nome: o.nome, capacidade: o.capacidade, pessoas: ativos.filter((i) => i.onibus === o.nome).map((i) => ({ nome: i.nome, pago: i.status === "confirmada" })),
        detalhes: [...(o.saida_em ? [["Saída", dataHora(o.saida_em)]] : []), ["Local", o.local_saida ?? o.cidade_saida]] as [string, string][],
      })),
    });
  }
  return mapas;
}

/** O que não pode passar: menor sem autorização e pedido com problema. */
async function Avisos({ id, itens, dinheiro }: { id: string; itens: ItemRoster[]; dinheiro: boolean }) {
  const semAutorizacao = itens.filter((i) => i.status === "confirmada" && i.menor && !i.autorizacao).length;
  const { data } = dinheiro
    ? await supabaseAdmin().from("pedidos").select("id, requer_atencao, comprador:pessoas!pedidos_comprador_id_fkey(nome), inscricoes!inner(evento_id)").eq("inscricoes.evento_id", id).not("requer_atencao", "is", null).limit(50)
    : { data: [] };
  if (!semAutorizacao && !data?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {semAutorizacao > 0 && <li><Link href={`/painel/eventos/${id}/inscricoes`} className="block rounded-lg bg-atencao-leve px-3 py-1.5 font-medium text-atencao">{semAutorizacao} menores sem autorização</Link></li>}
      {(data ?? []).map((a) => (
        <li key={a.id}><Link href={`/painel/financeiro/pedidos/${a.id}`} className="block rounded-lg bg-erro-leve px-3 py-1.5 font-medium text-erro">{(a.comprador as unknown as { nome: string }).nome}: {a.requer_atencao}</Link></li>
      ))}
    </ul>
  );
}

async function Confirmados({ id, itens }: { id: string; itens: ItemRoster[] }) {
  const { data: lotes } = await supabaseAdmin().from("lotes").select("vagas").eq("evento_id", id);
  const confirmados = itens.filter((i) => i.status === "confirmada");
  const presentes = confirmados.filter((i) => i.checkin_em).length;
  const vagas = totalVagas(lotes ?? []);
  return (
    <Link href={`/painel/eventos/${id}/inscricoes`} className="lado !gap-0 hover:!bg-[#f1f1ee]">
      <span className="text-suave">Confirmados</span>
      <strong className="grande !text-[38px]">{confirmados.length}</strong>
      <span className="text-suave">{[vagas && `de ${vagas} vagas`, presentes > 0 && `${presentes} já chegaram`].filter(Boolean).join(", ")}</span>
      <Curva datas={confirmados.map((i) => i.criado_em)} />
    </Link>
  );
}

const TONS_FORMA = ["#141414", "#8f8f8b", "#c4c4c0", "#dededa"];
const semCentavos = (v: number) => brl(v).replace(/,00$/, "");

async function Dinheiro({ id, dinheiro, lembra, abrePedido }: { id: string; dinheiro: boolean; lembra: boolean; abrePedido: boolean }) {
  const db = supabaseAdmin();
  const [{ data: pagamentos }, { data: parados }] = await Promise.all([
    dinheiro
      ? db.from("pagamentos").select("forma, valor_centavos, valor_liquido_centavos, pedidos!inner(inscricoes!inner(evento_id))").eq("pedidos.inscricoes.evento_id", id).in("status", ["confirmado", "recebido"]).limit(5000)
      : { data: [] },
    db.from("pedidos").select("id, valor_centavos, created_at, comprador:pessoas!pedidos_comprador_id_fkey(nome, telefone), inscricoes!inner(evento_id), fila_whatsapp(modelo, created_at)")
      .eq("inscricoes.evento_id", id).eq("status", "pendente").order("created_at").limit(500),
  ]);
  const bruto = (pagamentos ?? []).reduce((s, x) => s + x.valor_centavos, 0);
  const liquido = (pagamentos ?? []).reduce((s, x) => s + (x.valor_liquido_centavos ?? x.valor_centavos), 0);
  const porForma = Object.entries((pagamentos ?? []).reduce<Record<string, number>>((m, x) => ({ ...m, [x.forma]: (m[x.forma] ?? 0) + x.valor_centavos }), {})).sort((a, b) => b[1] - a[1]);
  const agora = new Date().getTime();

  return (
    <>
      {!!parados?.length && (
        <section className="lado">
          <h2>Falta pagar<span>{parados.length}</span></h2>
          <ul className="linhas max-h-[232px] overflow-y-auto">
            {parados.map((x) => {
              const c = x.comprador as unknown as { nome: string; telefone: string | null };
              const dias = Math.floor((agora - Date.parse(x.created_at)) / DIA);
              const lembrado = (x.fila_whatsapp as { modelo: string; created_at: string }[]).some((f) => f.modelo === "pagamento_lembrete_manual" && agora - Date.parse(f.created_at) < DIA);
              return (
                <li key={x.id}>
                  <Avatar nome={c.nome} />
                  <span className="min-w-0 flex-1">
                    {abrePedido ? <Link href={`/painel/financeiro/pedidos/${x.id}`} className="block truncate font-semibold hover:underline">{c.nome}</Link> : <span className="block truncate font-semibold">{c.nome}</span>}
                    <span className="block text-sm text-suave">{abrePedido && `${semCentavos(x.valor_centavos)}, `}<span className={dias >= 30 ? "text-erro" : ""}>{dias < 1 ? "de hoje" : dias === 1 ? "há 1 dia" : `há ${dias} dias`}</span></span>
                  </span>
                  {lembra && c.telefone && <Lembrar pedidoId={x.id} lembrado={lembrado} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {dinheiro && bruto > 0 && (
        <section className="lado">
          <h2>Recebido</h2>
          <Acao className="lado-ir" href="/painel/financeiro?area=eventos" icone="subir" rotulo="Abrir no financeiro" tom="suave" />
          <strong className="grande">{semCentavos(Math.round(bruto / 100) * 100)}</strong>
          {liquido !== bruto && <span className="text-suave">{brl(liquido)} líquido</span>}
          <div className="my-3 flex h-2.5 gap-[3px]" aria-hidden>{porForma.map(([f, v], i) => <i key={f} className="rounded-[4px]" style={{ flex: v, background: TONS_FORMA[Math.min(i, 3)] }} />)}</div>
          <ul className="legenda !flex-col">
            {porForma.map(([f, v], i) => <li key={f}><i style={{ background: TONS_FORMA[Math.min(i, 3)] }} />{FORMA[f] ?? f}<b className="ml-auto text-tinta">{semCentavos(v)}</b></li>)}
          </ul>
        </section>
      )}
    </>
  );
}

/** Próximos horários da programação. Durante o evento, começa no que vem agora. */
function Agora({ id, edita, itens }: { id: string; edita: boolean; itens: ItemProgramacao[] }) {
  const agora = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 16);
  const futuros = itens.filter((i) => `${i.dia} ${i.hora}` >= agora);
  const proximos = futuros.filter((i) => i.dia === futuros[0].dia).slice(0, 5);
  const url = `/painel/eventos/${id}/programacao`;
  if (!proximos.length && (!edita || itens.length)) return null;
  return (
    <section className="lado">
      <h2><b className="first-letter:uppercase">{!proximos.length ? "Programação" : proximos[0].dia === diaDe(new Date().toISOString()) ? "Hoje" : diaPorExtenso(proximos[0].dia)}</b></h2>
      <Acao className="lado-ir" href={url} icone={proximos.length ? "subir" : "mais"} rotulo={proximos.length ? "Programação completa" : "Montar programação"} tom="suave" />
      <ul className="programacao">
        {proximos.map((i) => (
          <li key={i.id}>
            <time>{i.hora}</time>
            <div className="min-w-0"><p className="truncate font-semibold">{i.titulo}</p><p className="truncate text-sm text-suave">{[i.conduz, i.local].filter(Boolean).join(", ")}</p></div>
            {i.tipo !== "programacao" && <Icone nome={i.tipo === "refeicao" ? "refeicao" : "onibus"} className="h-[17px] w-[17px] text-suave" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
