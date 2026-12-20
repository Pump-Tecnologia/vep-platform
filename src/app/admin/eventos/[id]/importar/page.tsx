import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirEquipePagina } from "@/lib/auth";
import { Importador } from "./importador";

export const metadata = { title: "Importar planilha" };

export default function ImportarPage({ params }: PageProps<"/admin/eventos/[id]/importar">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/admin/eventos/[id]/importar">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirEquipePagina(evento.igreja_id, ["secretaria"]);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href={`/admin/eventos/${id}`} className="text-sm text-slate-500">
          ← Painel
        </Link>
        <h1 className="text-2xl font-semibold">Importar vendas · {evento.nome}</h1>
        <p className="text-sm text-slate-600">
          Envie a planilha (Excel ou CSV) das vendas feitas fora do sistema. Você escolhe qual coluna é o quê, valida e só
          depois importa.
        </p>
      </div>
      <Importador eventoId={id} />
    </div>
  );
}
