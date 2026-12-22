import { Suspense } from "react";
import Link from "next/link";
import { catalogoEquipe, CATEGORIAS, vendaOnlineAtiva } from "@/lib/loja/catalogo";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl } from "@/lib/format";

export const metadata = { title: "Loja" };

const ESTOQUE_BAIXO = 3;

export default function LojaIgrejaPage({ params }: PageProps<"/admin/loja/[igreja]">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Painel params={params} />
    </Suspense>
  );
}

async function Painel({ params }: { params: PageProps<"/admin/loja/[igreja]">["params"] }) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId);
  const [produtos, online] = await Promise.all([catalogoEquipe(igreja.id), vendaOnlineAtiva(igreja.id)]);

  // Pedidos pagos com item ainda não entregue
  const { data: aRetirar } = await supabaseAdmin()
    .from("itens_pedido")
    .select("pedido_id, pedidos!inner(igreja_id, status)")
    .is("entregue_em", null)
    .eq("pedidos.igreja_id", igreja.id)
    .eq("pedidos.status", "pago");
  const pendentesRetirada = new Set((aRetirar ?? []).map((i) => i.pedido_id)).size;

  const base = "rounded-xl border p-4 text-center font-semibold";
  const atalho = `${base} border-slate-200 bg-white`;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Loja · {igreja.nome}</h1>
        <p className="text-sm text-slate-500">
          {online ? (
            <>
              Venda online ligada:{" "}
              <Link href={`/loja/${igreja.slug}`} className="underline">
                /loja/{igreja.slug}
              </Link>
            </>
          ) : (
            "Venda só no balcão."
          )}
        </p>
      </header>

      <nav className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Link href={`/admin/loja/${igreja.id}/pdv`} className={`${base} border-slate-900 bg-slate-900 text-white`}>
          Vender (PDV)
        </Link>
        <Link href={`/admin/loja/${igreja.id}/retirada`} className={atalho}>
          Retirada{pendentesRetirada ? ` (${pendentesRetirada})` : ""}
        </Link>
        <Link href={`/admin/loja/${igreja.id}/caixa`} className={atalho}>
          Caixa do dia
        </Link>
        <Link href={`/admin/loja/${igreja.id}/produtos/novo`} className={atalho}>
          + Produto
        </Link>
      </nav>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Produtos e estoque</h2>
        {produtos.map((p) => (
          <Link
            key={p.id}
            href={`/admin/loja/${igreja.id}/produtos/${p.id}`}
            className={`flex flex-col gap-1 rounded-xl border border-slate-200 bg-white p-4 ${p.ativo ? "" : "opacity-50"}`}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="font-semibold">{p.nome}</span>
              <span className="text-xs text-slate-500">
                {CATEGORIAS[p.categoria]}
                {p.ativo ? "" : " · inativo"}
              </span>
            </span>
            <span className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
              {p.variacoes
                .filter((v) => v.ativo)
                .map((v) => (
                  <span key={v.id} className={v.estoque <= ESTOQUE_BAIXO ? "font-medium text-red-700" : "text-slate-600"}>
                    {v.nome} {brl(v.valor_centavos)}
                    {` · ${v.estoque} un`}
                  </span>
                ))}
            </span>
          </Link>
        ))}
        {!produtos.length && <p className="text-slate-500">Nenhum produto cadastrado ainda.</p>}
      </section>
    </div>
  );
}
