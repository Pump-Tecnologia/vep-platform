import { Suspense } from "react";
import Link from "next/link";
import { lerBusca, Paginacao } from "@/components/paginacao";
import { Cabecalho, Carregando, Numero, Tabela, Vazio, botaoSec, campo } from "@/components/ui";
import { dataValida, fimDoDia, hojeBR, inicioDoDia } from "@/lib/datas";
import { brl, dataBR } from "@/lib/format";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { termoSeguro } from "@/lib/pessoas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Financeiro" };
const POR_PAGINA = 50;
const STATUS = ["pendente", "pago", "cancelado", "reembolsado", "expirado"];

export default function FinanceiroPage({ searchParams }: PageProps<"/painel/financeiro">) {
  return <Suspense fallback={<Carregando />}><Financeiro searchParams={searchParams} /></Suspense>;
}

async function Financeiro({ searchParams }: Pick<PageProps<"/painel/financeiro">, "searchParams">) {
  const { u } = await exigirArea("financeiro");
  const { filtros, pagina } = lerBusca(await searchParams, ["q", "status", "area", "de", "ate"]);
  const hoje = hojeBR();
  if (!dataValida(filtros.ate)) filtros.ate = hoje;
  if (!dataValida(filtros.de)) filtros.de = `${filtros.ate.slice(0, 7)}-01`;
  const atencao = filtros.status === "atencao";
  const igrejas = await igrejasFiltradas(u, "financeiro.ver");
  const db = supabaseAdmin();
  const deAtencao = db.from("pedidos_painel").select("id", { count: "exact", head: true }).in("igreja_id", igrejas);

  let q = db.from("pedidos_painel").select("*", { count: "exact" }).in("igreja_id", igrejas);
  // Pedido com problema aparece sempre, mesmo antigo
  if (atencao) q = q.not("requer_atencao", "is", null);
  else {
    q = q.gte("created_at", inicioDoDia(filtros.de)).lte("created_at", fimDoDia(filtros.ate));
    if (STATUS.includes(filtros.status)) q = q.eq("status", filtros.status);
  }
  if (filtros.area === "eventos" || filtros.area === "loja") q = q.eq("area", filtros.area);
  const termo = termoSeguro(filtros.q);
  const digitos = filtros.q.replace(/\D/g, "");
  if (termo) q = q.or([`comprador.ilike.*${termo}*`, ...(digitos.length >= 4 ? [`telefone.like.*${digitos}*`] : [])].join(","));

  const [{ data: resumo }, { data: pedidos, count }, { count: comProblema }] = await Promise.all([
    db.rpc("resumo_financeiro", { p_igrejas: igrejas, p_de: filtros.de, p_ate: filtros.ate }),
    q.order("created_at", { ascending: false }).order("id").range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1),
    deAtencao.not("requer_atencao", "is", null),
  ]);
  type Linha = { area: string; recebido_centavos: number; liquido_centavos: number; reembolsado_centavos: number };
  const linhas = (resumo ?? []) as Linha[];
  const soma = (c: "recebido_centavos" | "liquido_centavos" | "reembolsado_centavos", area?: string) => linhas.filter((l) => !area || l.area === area).reduce((s, l) => s + Number(l[c]), 0);

  return (
    <>
      <Cabecalho titulo="Financeiro" />
      <form className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col text-xs text-slate-500">De<input type="date" name="de" defaultValue={filtros.de} className={campo} /></label>
        <label className="flex flex-col text-xs text-slate-500">Até<input type="date" name="ate" defaultValue={filtros.ate} className={campo} /></label>
        <select name="area" defaultValue={filtros.area} className={campo} aria-label="Origem"><option value="">Eventos e loja</option><option value="eventos">Eventos</option><option value="loja">Loja</option></select>
        <select name="status" defaultValue={filtros.status} className={campo} aria-label="Situação">
          <option value="">Todas as situações</option>
          {STATUS.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          <option value="atencao">Precisa de atenção</option>
        </select>
        <input type="search" name="q" defaultValue={filtros.q} placeholder="Nome ou telefone" className={`${campo} min-w-0 flex-1`} aria-label="Buscar" />
        <button className={botaoSec}>Filtrar</button>
      </form>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Numero rotulo="Recebido no período" valor={brl(soma("recebido_centavos"))} />
        <Numero rotulo="Líquido, sem taxas" valor={brl(soma("liquido_centavos"))} />
        <Numero rotulo="Reembolsado" valor={brl(soma("reembolsado_centavos"))} />
        <Numero rotulo="Eventos" valor={brl(soma("recebido_centavos", "eventos"))} />
        <Numero rotulo="Loja" valor={brl(soma("recebido_centavos", "loja"))} />
        <Numero rotulo="Precisa de atenção" valor={comProblema ?? 0} alerta={!!comProblema} href="/painel/financeiro?status=atencao" />
      </section>
      <p className="text-sm text-slate-500">{count ?? 0} {count === 1 ? "pedido" : "pedidos"}{atencao ? " pra resolver, de qualquer data" : " criados no período"}</p>
      {pedidos?.length ? (
        <Tabela colunas={["Data", "Comprador", "O quê", "Valor", "Situação"]}>
          {pedidos.map((p) => (
            <tr key={p.id}>
              <td className="whitespace-nowrap">{dataBR(p.created_at)}</td>
              <td><Link href={`/painel/financeiro/pedidos/${p.id}`} className="font-medium underline-offset-2 hover:underline">{p.comprador}</Link></td>
              <td>{p.descricao}</td>
              <td className="whitespace-nowrap">{brl(p.valor_centavos)}</td>
              <td>{p.status}{p.requer_atencao && <span className="block text-xs text-red-700">{p.requer_atencao}</span>}</td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Nenhum pedido com esse filtro.</Vazio>}
      <Paginacao base="/painel/financeiro" filtros={filtros} pagina={pagina} porPagina={POR_PAGINA} total={count ?? 0} />
    </>
  );
}
