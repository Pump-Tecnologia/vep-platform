import { Suspense } from "react";
import Link from "next/link";
import { catalogoEquipe, CATEGORIAS, vendaOnlineAtiva } from "@/lib/loja/catalogo";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { botao } from "@/components/ui";
import { brl } from "@/lib/format";

export const metadata = { title: "Produtos" };

const ESTOQUE_BAIXO = 3;

export default function LojaIgrejaPage({ params }: PageProps<"/painel/loja/[igreja]/produtos">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Produtos params={params} />
    </Suspense>
  );
}

async function Produtos({ params }: { params: PageProps<"/painel/loja/[igreja]/produtos">["params"] }) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId, "loja.produtos");
  const [produtos, online] = await Promise.all([catalogoEquipe(igreja.id), vendaOnlineAtiva(igreja.id)]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">
          {online ? <>Venda online ligada: <Link href={`/loja/${igreja.slug}`} className="underline">/loja/{igreja.slug}</Link></> : "Venda só no balcão."}
        </p>
        <Link href={`/painel/loja/${igreja.id}/produtos/novo`} className={botao}>Novo produto</Link>
      </div>

      <section className="flex flex-col gap-2">
        {produtos.map((p) => (
          <Link
            key={p.id}
            href={`/painel/loja/${igreja.id}/produtos/${p.id}`}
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
