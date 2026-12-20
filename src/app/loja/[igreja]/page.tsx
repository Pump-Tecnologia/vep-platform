import { Suspense } from "react";
import { notFound } from "next/navigation";
import { catalogoPublico, igrejaPorSlug, vendaOnlineAtiva } from "@/lib/loja/catalogo";
import { LojaCliente } from "./loja-cliente";

export const metadata = { title: "Loja" };

export default function LojaPage({ params }: PageProps<"/loja/[igreja]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 p-4 sm:p-6">
      <Suspense fallback={<p className="p-6 text-slate-500">Carregando loja…</p>}>
        <Loja params={params} />
      </Suspense>
    </main>
  );
}

async function Loja({ params }: { params: PageProps<"/loja/[igreja]">["params"] }) {
  const { igreja: slug } = await params;
  const igreja = await igrejaPorSlug(slug);
  // Venda só no balcão por enquanto: a loja pública só abre se a igreja ligar a venda online
  if (!igreja || !(await vendaOnlineAtiva(igreja.id))) notFound();
  const produtos = await catalogoPublico(igreja.id);

  return (
    <div className="flex flex-col gap-6">
      {igreja.org && (
        <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {igreja.org.logo_url && <img src={igreja.org.logo_url} alt="" width={28} height={28} className="rounded" />}
          {igreja.org.nome}
        </div>
      )}
      <header>
        <h1 className="text-3xl font-semibold">Loja</h1>
        <p className="text-slate-600">{igreja.nome} · retirada na igreja ou no evento</p>
      </header>
      <LojaCliente igrejaSlug={igreja.slug} produtos={produtos} />
    </div>
  );
}
