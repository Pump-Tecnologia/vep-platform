import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { Carregando } from "@/components/ui";
import { diaDe, diaPorExtenso, hojeBR } from "@/lib/datas";
import { eventoDoPainel } from "@/lib/evento-painel";
import { brl, FORMA } from "@/lib/format";
import { rosterDoEvento } from "@/lib/roster";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { informacoesDo, programacaoDo } from "@/modulos/eventos/dados";
import { Equipe } from "@/modulos/eventos/equipe";
import { Informacoes } from "@/modulos/eventos/informacoes";
import { Lembrar } from "@/modulos/eventos/lembrar";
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
  const [tarefas, { data: equipe }, infos] = await Promise.all([
    tarefasDe("evento_id", id),
    supabaseAdmin().from("evento_equipe").select("papel, pessoas(id, nome, telefone)").eq("evento_id", id).order("created_at"),
    informacoesDo(id),
  ]);
  return (
    <div className="central">
      <div>
        {evento.tem_inscricao && <Inscricoes id={id} dinheiro={p("financeiro.ver")} lembra={p(["eventos.editar", "financeiro.baixar"])} abrePedido={p(["financeiro.ver", "eventos.vender"])} />}
        <Agora id={id} edita={edita} />
      </div>
      <aside>
        <ListaTarefas tarefas={tarefas} alvo={{ evento_id: id }} hoje={hojeBR()} edita={edita} />
        <Equipe eventoId={id} edita={edita} equipe={(equipe ?? []).map((e) => ({ ...(e.pessoas as unknown as { id: string; nome: string; telefone: string | null }), papel: e.papel }))} />
        <Informacoes eventoId={id} tipo="arquivo" itens={infos.filter((i) => i.tipo === "arquivo")} edita={edita} />
      </aside>
    </div>
  );
}

const DIA = 864e5;

async function Inscricoes({ id, dinheiro, lembra, abrePedido }: { id: string; dinheiro: boolean; lembra: boolean; abrePedido: boolean }) {
  const db = supabaseAdmin();
  const [itens, { data: lotes }, { data: pagamentos }, { data: parados }, { data: atencao }] = await Promise.all([
    rosterDoEvento(id),
    db.from("lotes").select("vagas").eq("evento_id", id),
    db.from("pagamentos").select("forma, valor_centavos, valor_liquido_centavos, pedidos!inner(inscricoes!inner(evento_id))").eq("pedidos.inscricoes.evento_id", id).in("status", ["confirmado", "recebido"]).limit(5000),
    db.from("pedidos").select("id, valor_centavos, created_at, comprador:pessoas!pedidos_comprador_id_fkey(nome, telefone), inscricoes!inner(evento_id), fila_whatsapp(modelo, created_at)")
      .eq("inscricoes.evento_id", id).eq("status", "pendente").order("created_at").limit(500),
    db.from("pedidos").select("id, requer_atencao, comprador:pessoas!pedidos_comprador_id_fkey(nome), inscricoes!inner(evento_id)").eq("inscricoes.evento_id", id).not("requer_atencao", "is", null).limit(50),
  ]);
  const confirmados = itens.filter((i) => i.status === "confirmada");
  const pendentes = itens.filter((i) => i.status === "pendente").length;
  const presentes = confirmados.filter((i) => i.checkin_em).length;
  const semAutorizacao = confirmados.filter((i) => i.menor && !i.autorizacao).length;
  // Lote sem limite = evento sem total de vagas
  const vagas = lotes?.length && lotes.every((l) => l.vagas) ? lotes.reduce((s, l) => s + l.vagas!, 0) : null;
  const bruto = (pagamentos ?? []).reduce((s, x) => s + x.valor_centavos, 0);
  const liquido = (pagamentos ?? []).reduce((s, x) => s + (x.valor_liquido_centavos ?? x.valor_centavos), 0);
  const porForma = Object.entries((pagamentos ?? []).reduce<Record<string, number>>((m, x) => ({ ...m, [x.forma]: (m[x.forma] ?? 0) + x.valor_centavos }), {})).sort((a, b) => b[1] - a[1]);
  const pago = confirmados.length + pendentes ? Math.round((confirmados.length / (confirmados.length + pendentes)) * 100) : 0;
  const lista = `/painel/eventos/${id}/inscricoes`;
  const agora = new Date().getTime();

  return (
    <>
      <section className="resumo" aria-label="Resumo">
        <Link href={lista} className="bloco-numero cheio">
          <strong>{confirmados.length}{vagas && <small> / {vagas}</small>}</strong>
          <span>confirmados</span>
          {vagas && <span className="medidor"><i style={{ width: `${Math.min(100, (confirmados.length / vagas) * 100)}%` }} /></span>}
        </Link>
        <div className="bloco-numero"><strong>{pago}%</strong><span>já pagaram</span><span className="medidor"><i style={{ width: `${pago}%` }} /></span></div>
        {dinheiro && <div className="bloco-numero"><strong>{brl(Math.round(bruto / 100) * 100).replace(/,00$/, "")}</strong><span>{liquido === bruto ? "recebidos" : `recebidos, ${brl(liquido)} líquido`}</span></div>}
        {presentes > 0 && <div className="bloco-numero"><strong>{presentes}<small> / {confirmados.length}</small></strong><span>chegaram</span></div>}
      </section>

      {(semAutorizacao > 0 || (dinheiro && !!atencao?.length)) && (
        <ul className="flex flex-wrap gap-2">
          {semAutorizacao > 0 && <li className="rounded-xl bg-atencao-leve px-4 py-3 font-medium text-atencao">{semAutorizacao} menores sem autorização</li>}
          {dinheiro && (atencao ?? []).map((a) => (
            <li key={a.id}><Link href={`/painel/financeiro/pedidos/${a.id}`} className="block rounded-xl bg-erro-leve px-4 py-3 font-medium text-erro">{(a.comprador as unknown as { nome: string }).nome}: {a.requer_atencao}</Link></li>
          ))}
        </ul>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {dinheiro && porForma.length > 0 && (
          <section className="superficie rounded-3xl p-5">
            <h2 className="mb-4 text-lg">Como pagaram</h2>
            <ul className="flex flex-col gap-4">
              {porForma.map(([f, v]) => (
                <li key={f}>
                  <p className="mb-1.5 flex justify-between"><span>{FORMA[f] ?? f}</span><span className="font-semibold">{brl(v)}</span></p>
                  <span className="medidor"><i style={{ width: `${(v / bruto) * 100}%` }} /></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!!parados?.length && (
          <section className="superficie rounded-3xl p-5">
            <h2 className="mb-3 flex justify-between text-lg">Falta pagar<span className="text-erro">{parados.length}</span></h2>
            <ul className="linhas max-h-80 overflow-y-auto">
              {parados.map((x) => {
                const c = x.comprador as unknown as { nome: string; telefone: string | null };
                const dias = Math.floor((agora - Date.parse(x.created_at)) / DIA);
                const lembrado = (x.fila_whatsapp as { modelo: string; created_at: string }[]).some((f) => f.modelo === "pagamento_lembrete_manual" && agora - Date.parse(f.created_at) < DIA);
                return (
                  <li key={x.id}>
                    <span className="min-w-0 flex-1">
                      {abrePedido ? <Link href={`/painel/financeiro/pedidos/${x.id}`} className="block truncate font-medium hover:text-cor">{c.nome}</Link> : <span className="block truncate font-medium">{c.nome}</span>}
                      <span className="block text-sm text-suave">{abrePedido && `${brl(x.valor_centavos)}, `}<span className={dias >= 3 ? "text-erro" : ""}>{dias < 1 ? "de hoje" : dias === 1 ? "há 1 dia" : `há ${dias} dias`}</span></span>
                    </span>
                    {lembra && c.telefone && <Lembrar pedidoId={x.id} lembrado={lembrado} />}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

/** Próximos horários da programação. Durante o evento, começa no que vem agora. */
async function Agora({ id, edita }: { id: string; edita: boolean }) {
  const itens = await programacaoDo(id);
  const agora = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 16);
  const futuros = itens.filter((i) => `${i.dia} ${i.hora}` >= agora);
  const proximos = futuros.filter((i) => i.dia === futuros[0].dia).slice(0, 4);
  const url = `/painel/eventos/${id}/programacao`;
  if (!proximos.length) return edita && !itens.length ? <section><h2 className="mb-3 text-xl">Programação</h2><Acao href={url} icone="mais" rotulo="Montar programação" tom="suave" /></section> : null;
  return (
    <section>
      <div className="mb-3 flex items-center justify-between"><h2 className="text-xl"><span className="inline-block first-letter:uppercase">{proximos[0].dia === diaDe(new Date().toISOString()) ? "Hoje" : diaPorExtenso(proximos[0].dia)}</span></h2><Acao href={url} icone="ir" rotulo="Programação completa" tom="suave" /></div>
      <ul className="programacao">
        {proximos.map((i) => (
          <li key={i.id} data-tipo={i.tipo}>
            <time>{i.hora}</time>
            <div className="min-w-0"><p className="text-lg font-semibold">{i.titulo}</p><p className="text-suave">{[i.conduz, i.local].filter(Boolean).join(", ")}</p></div>
            {i.tipo !== "programacao" && <Icone nome={i.tipo === "refeicao" ? "refeicao" : "onibus"} cheio className="h-6 w-6 text-cor" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
