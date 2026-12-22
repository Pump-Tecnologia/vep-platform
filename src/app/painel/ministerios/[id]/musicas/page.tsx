import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { Musicas } from "@/modulos/ministerios/musicas";

export const metadata = { title: "Músicas" };

export default function Page({ params, searchParams }: PageProps<"/painel/ministerios/[id]/musicas">) {
  return <Suspense fallback={<Carregando />}>{Promise.all([params, searchParams]).then(([p, s]) => <Musicas id={p.id} q={s.q} ambiente="painel" />)}</Suspense>;
}
