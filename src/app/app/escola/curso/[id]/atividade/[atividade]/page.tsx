import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { agoraMs, diaDe, diaEMes } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { atividadeDoAluno } from "@/lib/escola/aluno";
import { decimal } from "@/lib/format";
import { FazerAtividade } from "./fazer";

export const metadata = { title: "Atividade" };

export default function AtividadePage({ params }: PageProps<"/app/escola/curso/[id]/atividade/[atividade]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Atividade turma={p.id} id={p.atividade} />)}</Suspense>;
}

async function Atividade({ turma, id }: { turma: string; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const u = await exigirLogin();
  const a = await atividadeDoAluno(u.pessoaId, turma, id);
  if (!a) notFound();
  const e = a.entrega;
  const corrigida = e?.status === "corrigida";
  const fechou = !!a.prazo_em && Date.parse(a.prazo_em) < agoraMs() && !a.aceita_atraso;
  const aberta = !e || e.status === "devolvida";
  return (
    <>
      <Cabecalho titulo={a.tipo === "prova" ? "Prova" : "Trabalho"} voltar={`/app/escola/curso/${turma}`} />
      <section className="preto min-h-48">
        <h2>{a.titulo}</h2>
        <div className="flex items-end justify-between gap-3">
          <span className="capa-grande-letra">{corrigida ? decimal(e.nota) : <Icone nome={a.tipo === "prova" ? "prova" : "texto"} cheio />}</span>
          {!corrigida && <span className="etiqueta">{e && !aberta ? "Enviado" : fechou ? "Prazo encerrado" : a.prazo_em ? `Até ${diaEMes(diaDe(a.prazo_em))}` : "Sem prazo"}</span>}
        </div>
      </section>
      {a.instrucoes && <p className="bloco whitespace-pre-line leading-relaxed">{a.instrucoes}</p>}
      {e?.comentario && <section className="bloco"><h2>Do professor</h2><p className="whitespace-pre-line">{e.comentario}</p></section>}
      {aberta && !fechou
        ? <FazerAtividade matriculaId={a.matriculaId} atividadeId={a.atividade_id} questoes={a.questoes} texto={e?.texto ?? ""} arquivo={e?.arquivo_url ?? ""} />
        : e && <Enviado questoes={a.questoes} e={e} />}
    </>
  );
}

type Dados = NonNullable<Awaited<ReturnType<typeof atividadeDoAluno>>>;

const Enviado = ({ questoes, e }: { questoes: Dados["questoes"]; e: NonNullable<Dados["entrega"]> }) => (
  <>
    {e.texto && <p className="bloco whitespace-pre-line">{e.texto}</p>}
    {e.arquivo_url && <a href={e.arquivo_url} target="_blank" rel="noreferrer" className="toque"><span className="ladrilho"><Icone nome="arquivo" /></span><div><strong>Arquivo</strong></div><Icone nome="abrir" /></a>}
    {questoes.map((q, k) => {
      const r = e.escola_respostas.find((x) => x.questao_id === q.id);
      return <section key={q.id} className="bloco"><strong>{k + 1}. {q.enunciado}</strong><p className="mt-2 text-suave">{r?.opcao ? (q.opcoes as string[])[r.opcao - 1] : r?.texto || r?.arquivo_url || "Em branco"}</p></section>;
    })}
  </>
);
