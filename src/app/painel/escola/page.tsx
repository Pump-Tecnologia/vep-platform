import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Cartao, Tabela, Vazio } from "@/components/ui";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormTurma } from "./form";

export const metadata = { title: "Escola" };

export default function EscolaPage() {
  return <Suspense fallback={<Carregando />}><Turmas /></Suspense>;
}

async function Turmas() {
  const { u } = await exigirArea("escola");
  const db = supabaseAdmin();
  const [ver, editar] = await Promise.all([igrejasFiltradas(u, ["escola.ver", "escola.editar"]), igrejasFiltradas(u, "escola.editar")]);
  const [{ data: turmas }, { data: niveis }] = await Promise.all([
    db.from("escola_turmas")
      .select("id, nome, encerrada, inicio, escola_niveis(nome), igrejas(nome), professor:pessoas!escola_turmas_professor_id_fkey(nome), escola_matriculas(count)")
      .in("igreja_id", ver).eq("escola_matriculas.status", "ativa").order("encerrada").order("inicio", { ascending: false }),
    db.from("escola_niveis").select("id, nome, igrejas(nome)").in("igreja_id", editar).eq("ativo", true).order("ordem"),
  ]);
  type N = { nome: string } | null;
  return (
    <>
      <Cabecalho titulo="Escola" />
      {!!niveis?.length && (
        <Cartao>
          <details>
            <summary className="cursor-pointer font-medium">Nova turma</summary>
            <FormTurma niveis={niveis.map((n) => ({ id: n.id, nome: editar.length > 1 ? `${n.nome} · ${(n.igrejas as unknown as N)?.nome}` : n.nome }))} />
          </details>
        </Cartao>
      )}
      {turmas?.length ? (
        <Tabela colunas={["Turma", "Nível", "Professor", "Alunos ativos", "Igreja", "Situação"]}>
          {turmas.map((t) => (
            <tr key={t.id}>
              <td><Link href={`/painel/escola/turma/${t.id}`} className="font-medium underline-offset-2 hover:underline">{t.nome}</Link></td>
              <td>{(t.escola_niveis as unknown as N)?.nome}</td>
              <td>{(t.professor as unknown as N)?.nome ?? "Sem professor"}</td>
              <td>{(t.escola_matriculas as unknown as { count: number }[])[0]?.count ?? 0}</td>
              <td>{(t.igrejas as unknown as N)?.nome}</td>
              <td>{t.encerrada ? "encerrada" : "em andamento"}</td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Nenhuma turma por aqui.</Vazio>}
    </>
  );
}
