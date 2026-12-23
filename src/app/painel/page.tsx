import { Suspense } from "react";
import Link from "next/link";
import { Icone } from "@/components/icone";
import { MENU } from "@/components/painel/menu";
import { Carregando, Espaco, Faixa, FaixaVazia, ICONE_ESPACO } from "@/components/ui";
import type { Usuario } from "@/lib/auth";
import { filtroCelulas } from "@/lib/celulas/acesso";
import { daquiADias, hojeBR } from "@/lib/datas";
import { corEvento, iconeEvento } from "@/lib/evento-visual";
import { brl } from "@/lib/format";
import { ministeriosDoPainel } from "@/lib/ministerios/acesso";
import { exigirPainel, igrejasDoPainel, igrejasFiltradas } from "@/lib/painel";
import { pendencias, proximosEventos } from "@/lib/pendencias";
import type { AreaId } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Pra quem cuida de uma frente ou de todas: o que está parado, em ordem, e o número de cada frente. */
export default function VisaoGeralPage() {
  return (
    <Espaco area="igreja">
      <Suspense fallback={<FaixaVazia />}><Topo /></Suspense>
      <div className="grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:gap-14">
        <section className="min-w-0">
          <Suspense fallback={<Carregando />}><Fila /></Suspense>
        </section>
        <section className="min-w-0">
          <Suspense fallback={<Carregando />}><Mosaico /></Suspense>
        </section>
      </div>
    </Espaco>
  );
}

async function Topo() {
  const { u } = await exigirPainel();
  const { lista, atual } = await igrejasDoPainel(u);
  return <Faixa titulo={atual?.nome ?? (lista.length === 1 ? lista[0].nome : "Igreja toda")} arte="igreja" />;
}

async function Fila() {
  const { u } = await exigirPainel();
  const fila = await pendencias(u);
  if (!fila.length) {
    return (
      <div className="flex items-center gap-4 py-6 text-lg font-semibold">
        <Icone nome="feito" cheio className="h-12 w-12 text-cor" />Tudo em dia
      </div>
    );
  }
  return (
    <>
      <h2 className="mb-3 text-xl">Esperando você</h2>
      <ul className="fila">
        {fila.map((p) => (
          <li key={p.titulo + p.href}>
            <Link href={p.href} data-espaco={p.area}>
              <span className="ladrilho"><Icone nome={ICONE_ESPACO[p.area]} cheio /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{p.titulo}</span>
                {p.detalhe && <span className="block truncate text-sm text-suave">{p.detalhe}</span>}
              </span>
              <strong>{p.n}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

const qtd = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O número que resume cada frente. Só roda o das áreas que a pessoa tem. */
const NUMERO: Partial<Record<AreaId, (u: Usuario) => Promise<[string | number, string]>>> = {
  async pessoas(u) {
    const { count } = await supabaseAdmin().from("pessoas").select("id, vinculos!inner(igreja_id)", { count: "exact", head: true })
      .in("vinculos.igreja_id", await igrejasFiltradas(u, ["pessoas.ver", "pessoas.editar"])).eq("vinculos.status", "membro");
    return [count ?? 0, "membros"];
  },
  async celulas(u) {
    const filtro = await filtroCelulas(u, await igrejasFiltradas(u, ["celulas.ver", "celulas.editar"]));
    const { data } = filtro ? await supabaseAdmin().from("celulas_indicadores").select("membros").or(filtro) : { data: [] };
    return [(data ?? []).reduce((s, c) => s + (c.membros ?? 0), 0), `pessoas em ${qtd(data?.length ?? 0, "célula", "células")}`];
  },
  async escola(u) {
    const { data } = await supabaseAdmin().from("escola_turmas").select("id, escola_matriculas(count)")
      .in("igreja_id", await igrejasFiltradas(u, ["escola.ver", "escola.editar"])).eq("encerrada", false).eq("escola_matriculas.status", "ativa");
    return [(data ?? []).reduce((s, t) => s + ((t.escola_matriculas as unknown as { count: number }[])[0]?.count ?? 0), 0), `alunos em ${qtd(data?.length ?? 0, "turma", "turmas")}`];
  },
  async ministerios(u) {
    const ids = (await ministeriosDoPainel(u, await igrejasFiltradas(u, ["ministerios.ver", "ministerios.editar"]))).map((m) => m.id);
    const { count } = await supabaseAdmin().from("compromissos").select("id", { count: "exact", head: true }).in("ministerio_id", ids).eq("cancelado", false)
      .gte("inicio", daquiADias(0)).lte("inicio", daquiADias(7));
    return [count ?? 0, "compromissos em 7 dias"];
  },
  async loja(u) {
    const { count } = await supabaseAdmin().from("produtos").select("id", { count: "exact", head: true })
      .in("igreja_id", await igrejasFiltradas(u, ["loja.vender", "loja.produtos", "loja.caixa"])).eq("ativo", true);
    return [count ?? 0, "produtos à venda"];
  },
  async financeiro(u) {
    const hoje = hojeBR();
    const { data } = await supabaseAdmin().rpc("resumo_financeiro", { p_igrejas: await igrejasFiltradas(u, "financeiro.ver"), p_de: `${hoje.slice(0, 7)}-01`, p_ate: hoje });
    return [brl(((data ?? []) as { recebido_centavos: number }[]).reduce((s, l) => s + Number(l.recebido_centavos), 0)), "recebidos no mês"];
  },
};

async function Mosaico() {
  const { u, areas } = await exigirPainel();
  const minhas = MENU.filter((m) => areas.has(m.area) && NUMERO[m.area]);
  const [eventos, ...numeros] = await Promise.all([areas.has("eventos") ? proximosEventos(u) : [], ...minhas.map((m) => NUMERO[m.area]!(u))]);
  return (
    <div className="mosaico">
      {eventos.map((e, i) => (
        <Link key={e.id} href={`/painel/eventos/${e.id}`} data-espaco="evento" style={corEvento(e.cor)} className={i ? "" : "largo"}>
          <Icone nome={iconeEvento(e.icone)} cheio />
          <strong>{e.dias ? `${e.dias} ${e.dias === 1 ? "dia" : "dias"}` : "É hoje"}</strong>
          <span>{e.nome}{e.inscreve && `, ${e.confirmados} confirmados`}</span>
        </Link>
      ))}
      {minhas.map((m, i) => (
        <Link key={m.area} href={m.href} data-espaco={m.area} aria-label={`${m.nome}: ${numeros[i][0]} ${numeros[i][1]}`}>
          <Icone nome={ICONE_ESPACO[m.area]} cheio />
          <strong className={String(numeros[i][0]).length > 9 ? "!text-2xl" : ""}>{numeros[i][0]}</strong>
          <span>{numeros[i][1]}</span>
        </Link>
      ))}
    </div>
  );
}
