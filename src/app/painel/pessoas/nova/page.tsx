import { Suspense } from "react";
import { Cabecalho, Carregando, Cartao } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth";
import { igrejasDoPainel } from "@/lib/painel";
import { pode } from "@/lib/permissoes";
import { FormPessoa } from "../form";

export const metadata = { title: "Nova pessoa" };

export default function NovaPessoaPage() {
  return <Suspense fallback={<Carregando />}><Nova /></Suspense>;
}

async function Nova() {
  const u = await exigirPermissao("pessoas.editar");
  const { lista, atual } = await igrejasDoPainel(u);
  const igrejas = lista.filter((i) => pode(u.permissoes, i.id, "pessoas.editar"));
  const padrao = igrejas.find((i) => i.id === atual?.id) ?? igrejas[0];
  return (
    <>
      <Cabecalho titulo="Nova pessoa" voltar="/painel/pessoas" />
      <Cartao><FormPessoa igrejas={igrejas.map((i) => ({ id: i.id, nome: i.nome, status: i.id === padrao.id ? "membro" : "" }))} /></Cartao>
    </>
  );
}
