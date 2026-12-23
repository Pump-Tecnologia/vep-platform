import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { catalogoPublico, igrejaPorSlug, vendaOnlineAtiva } from "@/lib/loja/catalogo";
import { LojaCliente } from "./loja-cliente";

export const metadata = { title: "Loja" };

export default function LojaPage({ params }: PageProps<"/loja/[igreja]">) {
  return (
    <Espaco area="loja" estreito>
      <Suspense fallback={<FaixaVazia />}>
        <Loja params={params} />
      </Suspense>
    </Espaco>
  );
}

async function Loja({ params }: { params: PageProps<"/loja/[igreja]">["params"] }) {
  const { igreja: slug } = await params;
  const igreja = await igrejaPorSlug(slug);
  // Venda só no balcão por enquanto: a loja pública só abre se a igreja ligar a venda online
  if (!igreja || !(await vendaOnlineAtiva(igreja.id))) notFound();
  const produtos = await catalogoPublico(igreja.id);

  return (
    <>
      <Faixa titulo="Loja" sobre={igreja.nome} arte="loja" />
      <LojaCliente igrejaSlug={igreja.slug} produtos={produtos} />
    </>
  );
}
