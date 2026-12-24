import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Capa, Dia } from "@/components/app/capa";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { aulasDoAluno, minhaEscola } from "@/lib/escola/aluno";
import { Cheguei } from "../../../../cheguei";
import { Material } from "../../../../curso";

export const metadata = { title: "Aula" };

export default function AulaPage({ params }: PageProps<"/app/escola/curso/[id]/aula/[aula]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Aula turma={p.id} id={p.aula} />)}</Suspense>;
}

async function Aula({ turma, id }: { turma: string; id: string }) {
  const u = await exigirLogin();
  const curso = (await minhaEscola(u.pessoaId)).find((c) => c.turma_id === turma);
  const aula = curso && (await aulasDoAluno(u.pessoaId, turma))?.aulas.find((a) => a.id === id);
  if (!aula) notFound();
  const video = aula.materiais.find((m) => m.tipo === "video");
  return (
    <>
      <Cabecalho titulo={`Aula ${aula.numero}`} voltar={`/app/escola/curso/${turma}`} />
      <Capa cor={curso.cor} imagem={curso.capa_url} topo={<><Dia data={aula.inicio} grande /><div><strong>{aula.titulo === `Aula ${aula.numero}` ? curso.escola : aula.titulo}</strong><p>{[`${semanaCheia(diaDe(aula.inicio))}, ${horaDe(aula.inicio)}`, curso.turma.online ? "On-line" : curso.turma.local].filter(Boolean).join(", ")}</p></div></>}>
        <div className="lado-a-lado">
          {video && <a href={video.url} target="_blank" rel="noreferrer" className="pilula"><span>Assistir</span><span><Icone nome="video" cheio /></span></a>}
          {aula.presente !== null ? <span className="etiqueta"><Icone nome={aula.presente ? "salvar" : "fechar"} />{aula.presente ? "Você veio" : "Você faltou"}</span> : aula.checkinAberto && <Cheguei aulaId={aula.id} />}
        </div>
      </Capa>
      {aula.materiais.filter((m) => m !== video).map((m) => <Material key={m.id} titulo={m.titulo} url={m.url} />)}
      {aula.resumo && <p className="bloco whitespace-pre-line leading-relaxed">{aula.resumo}</p>}
    </>
  );
}
