import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando } from "@/components/ui";
import { grupoGerido, type Grupo } from "@/lib/app/equipe";
import { exigirLogin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { GRUPO } from "@/modulos/equipe/papeis";
import { EditorPapeis, type NoGrupo } from "./editor";

export const metadata = { title: "Liderança" };

export default function GrupoPage({ params }: PageProps<"/app/equipe/lideres/[tipo]/[id]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <DoGrupo {...p} />)}</Suspense>;
}

async function DoGrupo({ tipo, id }: { tipo: string; id: string }) {
  const g = await grupoGerido(await exigirLogin(), tipo, id);
  if (!g) notFound();
  return (
    <Tela area={GRUPO[g.tipo].area}>
      <Cabecalho titulo={g.nome} sobre={g.sobre} arte={GRUPO[g.tipo].icone} voltar="/app/equipe/lideres" />
      <EditorPapeis tipo={g.tipo} id={g.id} gente={await genteDo(g)} />
    </Tela>
  );
}

type P = { id: string; nome: string };
async function genteDo(g: Grupo): Promise<NoGrupo[]> {
  const db = supabaseAdmin();
  if (g.tipo === "rede") return g.lideres.map((l) => ({ ...l, papel: "responsavel" }));
  if (g.tipo === "celula") {
    const { data } = await db.from("celula_participantes").select("funcao, pessoas(id, nome)").eq("celula_id", g.id).is("ate", null);
    return (data ?? []).map((x) => ({ ...(x.pessoas as unknown as P), papel: x.funcao === "frequentador" ? "membro" : x.funcao }));
  }
  if (g.tipo === "ministerio") {
    const { data } = await db.from("ministerio_membros").select("funcao, status, pessoas(id, nome)").eq("ministerio_id", g.id).neq("status", "saiu");
    return (data ?? []).map((x) => ({ ...(x.pessoas as unknown as P), papel: x.funcao }));
  }
  const { data: t } = await db.from("escola_turmas").select("professor:pessoas!escola_turmas_professor_id_fkey(id, nome), coordenador:pessoas!escola_turmas_coordenador_id_fkey(id, nome), escola_turma_professores(pessoas(id, nome))").eq("id", g.id).single();
  if (!t) return [];
  return [
    ...(t.professor ? [{ ...(t.professor as unknown as P), papel: "professor" }] : []),
    ...(t.coordenador ? [{ ...(t.coordenador as unknown as P), papel: "coordenador" }] : []),
    ...(t.escola_turma_professores as unknown as { pessoas: P }[]).map((x) => ({ ...x.pessoas, papel: "auxiliar" })),
  ];
}
