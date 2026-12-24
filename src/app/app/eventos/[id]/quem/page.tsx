import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando } from "@/components/ui";
import { eventoDoApp } from "@/lib/app/eventos";
import { exigirLogin } from "@/lib/auth";
import { quemComprou } from "@/lib/evento-compras";
import { Quem } from "./quem";

export const metadata = { title: "Quem vai" };

export default function QuemVaiPage({ params }: PageProps<"/app/eventos/[id]/quem">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <QuemVai id={p.id} />)}</Suspense>;
}

/** Só pra quem cuida de gente: quem já comprou e quem falta, com o WhatsApp na mão. */
async function QuemVai({ id }: { id: string }) {
  const u = await exigirLogin();
  const e = await eventoDoApp(u.pessoaId, id);
  const gente = e && (await quemComprou(u, id));
  if (!gente) notFound();
  return (
    <Tela area="evento" cor={e!.cor}>
      <Cabecalho titulo="Quem vai" voltar={`/app/eventos/${id}`} />
      <Quem evento={e!.nome} pessoas={gente.pessoas} />
    </Tela>
  );
}
