import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Tabela, Vazio } from "@/components/ui";
import { filtroCelulas } from "@/lib/celulas/acesso";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Líderes em treinamento" };

export default function LideresPage() {
  return <Suspense fallback={<Carregando />}><Lideres /></Suspense>;
}

async function Lideres() {
  const { u } = await exigirArea("celulas");
  // A ficha com as notas é só da supervisão: quem tem só leitura não entra aqui
  const filtro = await filtroCelulas(u, await igrejasFiltradas(u, "celulas.editar"));
  const { data: lista } = filtro
    ? await supabaseAdmin().from("saude_lideres_treinamento").select("pessoa_id, nome, celula, indice, criterios_sem_dado").or(filtro).order("indice", { ascending: false, nullsFirst: false })
    : { data: [] };
  return (
    <>
      <Cabecalho titulo="Líderes em treinamento" />
      {lista?.length ? (
        <Tabela colunas={["Pessoa", "Célula", "Índice de saúde (0 a 100)", "Critérios sem dado"]}>
          {lista.map((s) => (
            <tr key={s.pessoa_id}>
              <td><Link href={`/painel/celulas/saude/${s.pessoa_id}`} className="font-medium underline-offset-2 hover:underline">{s.nome}</Link></td>
              <td>{s.celula}</td>
              <td className="font-medium">{s.indice ?? "–"}</td>
              <td>{s.criterios_sem_dado}</td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Nenhum líder em treinamento nas células que você supervisiona.</Vazio>}
    </>
  );
}
