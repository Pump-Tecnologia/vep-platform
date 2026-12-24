import { Suspense } from "react";
import Link from "next/link";
import { Capa } from "@/components/app/capa";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { agoraMs, diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { turmasQueEnsino } from "@/lib/escola/acesso";
import { minhaEscola } from "@/lib/escola/aluno";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Curso } from "./curso";

export const metadata = { title: "Escolas" };

export default function EscolaPage() {
  return <Suspense fallback={<Carregando />}><Escola /></Suspense>;
}

async function Escola() {
  const u = await exigirLogin();
  const [cursos, ensino] = await Promise.all([minhaEscola(u.pessoaId), turmasQueEnsino(u.pessoaId)]);
  const { data: turmas } = ensino.length
    ? await supabaseAdmin().from("escola_turmas").select("id, nome, encerrada, escola_aulas(inicio)").in("id", ensino).gte("escola_aulas.inicio", new Date(agoraMs() - 2 * 36e5).toISOString()).order("inicio", { ascending: false })
    : { data: [] };
  return (
    <>
      <Cabecalho titulo="Escolas" voltar="/app/mais" />
      {/* uma escola só: já abre nela */}
      {cursos.length === 1 ? <Curso c={cursos[0]} pessoaId={u.pessoaId} /> : cursos.map((c) => (
        <Link key={c.matricula_id} href={`/app/escola/curso/${c.turma_id}`} className="capa-elo">
          <Capa cor={c.cor} imagem={c.capa_url} topo={<div><h2>{c.escola}</h2><p>{c.modulo}</p></div>}>
            <div className="lado-a-lado !items-end"><span className="capa-conta porcento"><b>{Math.round(c.progresso_pct ?? 0)}</b><span>%</span></span><span className="redondo claro"><Icone nome="ir" /></span></div>
          </Capa>
        </Link>
      ))}
      {!!turmas?.length && (
        <section className="bloco-app">
          <h2>Você ensina</h2>
          {turmas.map((t) => {
            const proxima = t.escola_aulas.map((a) => a.inicio).sort()[0];
            return (
              <Link key={t.id} href={`/app/escola/turma/${t.id}`} className="toque">
                <span className="ladrilho"><Icone nome="escola" cheio /></span>
                <div><strong>{t.nome}</strong><small>{t.encerrada ? "Encerrada" : proxima && `${semanaCheia(diaDe(proxima))}, ${horaDe(proxima)}`}</small></div>
                <Icone nome="ir" />
              </Link>
            );
          })}
        </section>
      )}
      {!cursos.length && !turmas?.length && <Vazio>Você não está em nenhuma turma</Vazio>}
    </>
  );
}
