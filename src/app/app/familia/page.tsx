import { Suspense } from "react";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando } from "@/components/ui";
import { dependentes } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { FormDependente } from "./form";

export const metadata = { title: "Família" };

export default function FamiliaPage() {
  return <Suspense fallback={<Carregando />}><Familia /></Suspense>;
}

async function Familia() {
  const u = await exigirLogin();
  const lista = await dependentes(u.pessoaId);
  return (
    <Tela area="pessoas">
      <Cabecalho titulo="Família" arte="familia" voltar="/app/mais" />
      {lista.map((d) => <FormDependente key={d.id} d={d} />)}
      <FormDependente key={`novo-${lista.length}`} aberto={!lista.length} />
    </Tela>
  );
}
