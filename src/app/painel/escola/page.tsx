import { AcaoAbre } from "@/components/acao";
import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Cartao, Tabela, Vazio } from "@/components/ui";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormTurma } from "./form";
import { IdentidadeEscola } from "./identidade";

export const metadata = { title: "Escola" };

export default function EscolaPage() {
  return <Suspense fallback={<Carregando />}><Turmas /></Suspense>;
}

async function Turmas() {
  const { u } = await exigirArea("escola");
  const db = supabaseAdmin();
  const [ver, editar] = await Promise.all([igrejasFiltradas(u, ["escola.ver", "escola.editar"]), igrejasFiltradas(u, "escola.editar")]);
  const [{ data: turmas }, { data: niveis }, { data: escolas }] = await Promise.all([
    db.from("escola_turmas")
      .select("id, nome, encerrada, inicio, escola_niveis(nome), igrejas(nome), professor:pessoas!escola_turmas_professor_id_fkey(nome), escola_matriculas(count)")
      .in("igreja_id", ver).eq("escola_matriculas.status", "ativa").order("encerrada").order("inicio", { ascending: false }),
    db.from("escola_niveis").select("id, nome, igrejas(nome)").in("igreja_id", editar).eq("ativo", true).order("ordem"),
    db.from("escolas").select("id, nome, cor, capa_url").in("igreja_id", editar).eq("ativa", true).order("ordem"),
  ]);
  type N = { nome: string } | null;
  return (
    <>
      <Cabecalho titulo="Escola" />
      {!!niveis?.length && (
        <details className="abre">
            <AcaoAbre icone="mais" rotulo="Nova turma" />
            <FormTurma niveis={niveis.map((n) => ({ id: n.id, nome: editar.length > 1 ? `${n.nome} · ${(n.igrejas as unknown as N)?.nome}` : n.nome }))} />
          </details>
      )}
      {turmas?.length ? (
        <Tabela colunas={["Turma", "Nível", "Professor", "Alunos ativos", "Igreja", "Situação"]}>
          {turmas.map((t) => (
            <tr key={t.id}>
              <td><Link href={`/painel/escola/turma/${t.id}`} className="font-medium hover:text-cor">{t.nome}</Link></td>
              <td>{(t.escola_niveis as unknown as N)?.nome}</td>
              <td>{(t.professor as unknown as N)?.nome ?? "Sem professor"}</td>
              <td>{(t.escola_matriculas as unknown as { count: number }[])[0]?.count ?? 0}</td>
              <td>{(t.igrejas as unknown as N)?.nome}</td>
              <td>{t.encerrada ? "encerrada" : "em andamento"}</td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Nenhuma turma por aqui.</Vazio>}
      {!!escolas?.length && (
        <div className="grid gap-3 xl:grid-cols-2">
          {escolas.map((e) => <Cartao key={e.id}><IdentidadeEscola escola={e} /></Cartao>)}
        </div>
      )}
    </>
  );
}
