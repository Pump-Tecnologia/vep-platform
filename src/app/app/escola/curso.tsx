import Link from "next/link";
import { Capa } from "@/components/app/capa";
import { Icone } from "@/components/icone";
import { diaDe, diaEMes, horaDe, semanaCheia } from "@/lib/app/datas";
import { aulasDoAluno, materiaisDaLoja, type minhaEscola } from "@/lib/escola/aluno";
import { decimal } from "@/lib/format";
import { Cheguei } from "./cheguei";

type CursoDoAluno = Awaited<ReturnType<typeof minhaEscola>>[number];

const SITUACAO = { aprovada: "Aprovado", reprovada: "Encerrada", pendente: "Aguardando" } as Record<string, string>;
const NA_LOJA = { tem: "Você já tem", retirar: "Pode retirar", pagar: "Falta pagar", disponivel: "Na loja", esgotado: "Esgotado" } as const;

/** Onde a pessoa está no módulo, o que tem pra entregar e as aulas. */
export async function Curso({ c, pessoaId }: { c: CursoDoAluno; pessoaId: string }) {
  const [conteudo, loja] = await Promise.all([aulasDoAluno(pessoaId, c.turma_id), materiaisDaLoja(pessoaId, c.nivelId, c.igrejaId)]);
  const aulas = conteudo?.aulas ?? [];
  const base = `/app/escola/curso/${c.turma_id}`;
  const pct = Math.round(c.progresso_pct ?? 0);
  const proxima = c.proximas[0] && aulas.find((a) => a.id === c.proximas[0].id);
  const dadas = aulas.filter((a) => a.presente !== null || (proxima ? a.numero < proxima.numero : true));
  return (
    <>
      <Capa cor={c.cor} imagem={c.capa_url} topo={<><div><h2>{c.escola}</h2><p>{c.modulo}</p></div>{c.status !== "ativa" ? <span className="etiqueta !bg-superficie">{SITUACAO[c.status]}</span> : c.aguardandoResultado && <span className="etiqueta !bg-superficie">Aguardando nota</span>}</>}>
        <span className="capa-conta porcento"><b>{pct}</b><span>%</span></span>
        <span className="passos" role="img" aria-label={`${pct}% do módulo`}>{Array.from({ length: 10 }, (_, k) => <i key={k} data-feito={k < Math.round(pct / 10) || undefined} />)}</span>
      </Capa>
      {proxima && (
        <div className="toque !min-h-[88px] !pl-5">
          <Link href={`${base}/aula/${proxima.id}`} className="toque-meio"><small>{semanaCheia(diaDe(proxima.inicio))}, {horaDe(proxima.inicio)}</small><strong className="!text-[19px]">{proxima.titulo}</strong></Link>
          {proxima.checkinAberto && !proxima.presente ? <Cheguei aulaId={proxima.id} /> : <Link href={`${base}/aula/${proxima.id}`} aria-label="Abrir a aula" className="redondo"><Icone nome="ir" /></Link>}
        </div>
      )}
      {c.atividades.length > 0 && (
        <div className="fichas">
          {c.atividades.map((a) => {
            const nota = a.entrega?.status === "corrigida" ? a.entrega.nota : null;
            const estado = a.entrega ? (nota !== null ? "Corrigido" : a.entrega.status === "devolvida" ? "Refazer" : "Enviado") : "Falta enviar";
            return (
              <Link key={a.atividade_id} href={`${base}/atividade/${a.atividade_id}`} className="ficha">
                <div><Icone nome={a.tipo === "prova" ? "prova" : "texto"} cheio />{nota !== null ? <b>{decimal(nota)}</b> : !a.entrega && a.prazo_em && <span className="etiqueta">{diaEMes(diaDe(a.prazo_em))}</span>}</div>
                <div><strong>{a.titulo}</strong><small>{estado}</small></div>
              </Link>
            );
          })}
        </div>
      )}
      {loja.itens.map((m) => (
        <Link key={m.produto_id} href="/app/loja" className="toque">
          <span className="ladrilho"><Icone nome="livro" cheio /></span>
          <div><strong>{m.nome}</strong><small>{NA_LOJA[m.situacao]}</small></div>
          <span className={`redondo ${m.situacao === "tem" ? "claro" : ""}`}><Icone nome={m.situacao === "tem" ? "salvar" : "loja"} cheio={m.situacao !== "tem"} /></span>
        </Link>
      ))}
      {conteudo?.doModulo.map((m) => <Material key={m.id} titulo={m.titulo} url={m.url} />)}
      {dadas.length > 0 && (
        <section className="bloco-app">
          <h2>Aulas</h2>
          {dadas.toReversed().slice(0, 40).map((a) => (
            <Link key={a.id} href={`${base}/aula/${a.id}`} className="toque">
              <span className="ladrilho text-lg font-semibold">{a.numero}</span>
              <div><strong>{a.titulo}</strong><small>{diaEMes(diaDe(a.inicio))}</small></div>
              {a.presente !== null && <span className="redondo claro" role="img" aria-label={a.presente ? "Você veio" : "Você faltou"}><Icone nome={a.presente ? "salvar" : "fechar"} className={`icone ${a.presente ? "" : "text-erro"}`} /></span>}
            </Link>
          ))}
        </section>
      )}
    </>
  );
}

export const Material = ({ titulo, url }: { titulo: string; url: string }) => (
  <a href={url} target="_blank" rel="noreferrer" className="toque"><span className="ladrilho"><Icone nome="arquivo" /></span><div><strong>{titulo}</strong></div><span className="redondo claro"><Icone nome="abrir" /></span></a>
);
