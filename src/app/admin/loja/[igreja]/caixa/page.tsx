import { Suspense } from "react";
import Link from "next/link";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl } from "@/lib/format";

export const metadata = { title: "Caixa da loja" };

const NOMES_FORMA: Record<string, string> = {
  DINHEIRO: "Dinheiro",
  MAQUININHA: "Maquininha",
  PIX: "PIX",
  CREDIT_CARD: "Cartão (online)",
  BOLETO: "Boleto",
  ISENTO: "Isento",
};

const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

export default function CaixaPage({ params, searchParams }: PageProps<"/admin/loja/[igreja]/caixa">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Caixa params={params} searchParams={searchParams} />
    </Suspense>
  );
}

interface Linha {
  origem: string;
  vendedor_id: string | null;
  forma: string;
  pedidos: number;
  bruto_centavos: number;
  liquido_centavos: number;
}

async function Caixa({
  params,
  searchParams,
}: {
  params: PageProps<"/admin/loja/[igreja]/caixa">["params"];
  searchParams: PageProps<"/admin/loja/[igreja]/caixa">["searchParams"];
}) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId);
  const q = (await searchParams).dia;
  const dia = typeof q === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : hojeBR();

  const db = supabaseAdmin();
  const { data } = await db
    .from("caixa_loja")
    .select("origem, vendedor_id, forma, pedidos, bruto_centavos, liquido_centavos")
    .eq("igreja_id", igreja.id)
    .eq("dia", dia);
  const linhas = (data ?? []) as Linha[];

  const vendedorIds = [...new Set(linhas.map((l) => l.vendedor_id).filter(Boolean))] as string[];
  const { data: vendedores } = vendedorIds.length
    ? await db.from("pessoas").select("id, nome").in("id", vendedorIds)
    : { data: [] as { id: string; nome: string }[] };
  const nome = (id: string | null) => (id ? (vendedores?.find((v) => v.id === id)?.nome ?? "?") : "Online (app)");

  const total = linhas.reduce((s, l) => s + l.bruto_centavos, 0);
  const porForma = Object.entries(
    linhas.reduce<Record<string, number>>((acc, l) => ({ ...acc, [l.forma]: (acc[l.forma] ?? 0) + l.bruto_centavos }), {}),
  );
  const porVendedor = Object.entries(
    linhas.reduce<Record<string, Record<string, number>>>((acc, l) => {
      const k = nome(l.vendedor_id);
      acc[k] = { ...acc[k], [l.forma]: (acc[k]?.[l.forma] ?? 0) + l.bruto_centavos };
      return acc;
    }, {}),
  );

  return (
    <div className="flex flex-col gap-4">
      <Link href={`/admin/loja/${igreja.id}`} className="text-sm text-slate-500">
        ← Loja
      </Link>
      <div className="flex items-end justify-between gap-2">
        <h1 className="text-2xl font-semibold">Caixa da loja</h1>
        <form className="flex gap-2">
          <input type="date" name="dia" defaultValue={dia} className="rounded-lg border border-slate-300 px-2 py-1.5" />
          <button className="rounded-lg border border-slate-300 px-3">Ver</button>
        </form>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-500">Total vendido no dia</p>
        <p className="text-3xl font-semibold">{brl(total)}</p>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {porForma.map(([f, v]) => (
            <li key={f} className="flex justify-between">
              <span>{NOMES_FORMA[f] ?? f}</span>
              <span className="font-medium">{brl(v)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Por vendedor</h2>
        {porVendedor.map(([v, formas]) => (
          <div key={v} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="font-semibold">{v}</p>
            <ul className="mt-1 flex flex-col gap-0.5 text-sm">
              {Object.entries(formas).map(([f, val]) => (
                <li key={f} className="flex justify-between">
                  <span>{NOMES_FORMA[f] ?? f}</span>
                  <span>{brl(val)}</span>
                </li>
              ))}
            </ul>
            {formas.DINHEIRO ? <p className="mt-1 text-sm text-slate-500">Conferir na gaveta: {brl(formas.DINHEIRO)} em dinheiro</p> : null}
          </div>
        ))}
        {!linhas.length && <p className="text-slate-500">Nenhuma venda paga nesse dia.</p>}
      </section>
    </div>
  );
}
