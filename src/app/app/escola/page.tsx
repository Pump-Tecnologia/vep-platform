import { Suspense } from "react";
import Link from "next/link";
import { Tela } from "@/components/app/tela";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Situacao, Vazio } from "@/components/ui";
import { agoraMs, diaDe, horaDe, nomeDoDia } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { turmasQueEnsino } from "@/lib/escola/acesso";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Escola" };

export default function EscolaPage() {
  return <Suspense fallback={<Carregando />}><Escola /></Suspense>;
}

async function Escola() {
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const [ensino, { data: boletim }] = await Promise.all([
    turmasQueEnsino(u.pessoaId),
    db.from("escola_boletim").select("turma_id, presencas, faltas, frequencia_pct, frequencia_min, total_aulas, status").eq("pessoa_id", u.pessoaId),
  ]);
  const agora = agoraMs();
  const { data: turmas } = await db.from("escola_turmas").select("id, nome, local, online, encerrada, escola_niveis(nome), escola_aulas(numero, inicio, tema)")
    .in("id", [...new Set([...ensino, ...(boletim ?? []).map((b) => b.turma_id)])]).gte("escola_aulas.inicio", new Date(agora - 2 * 36e5).toISOString()).order("inicio", { ascending: false });
  const lista = (turmas ?? []).map((t) => ({
    ...t, nivel: (t.escola_niveis as unknown as { nome: string }).nome, boletim: boletim?.find((b) => b.turma_id === t.id), ensina: ensino.includes(t.id),
    proxima: [...t.escola_aulas].sort((a, b) => a.inicio.localeCompare(b.inicio))[0],
  }));
  return (
    <Tela area="escola">
      <Cabecalho titulo="Escola" arte="escola" voltar="/app/mais" />
      {lista.filter((t) => t.boletim).map((t) => {
        const b = t.boletim!;
        const feitas = b.presencas + b.faltas;
        const baixa = b.frequencia_pct !== null && b.frequencia_min !== null && b.frequencia_pct < b.frequencia_min;
        return (
          <section key={t.id} className="superficie flex flex-col gap-4 rounded-xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="text-xl">{t.nivel}</h2><p className="text-suave">{t.nome}</p></div>
              {b.status !== "ativa" ? <Situacao s="neutro">{{ pendente: "Aguardando", aprovada: "Aprovado", reprovada: "Encerrada", desistente: "Encerrada" }[b.status as string]}</Situacao> : baixa && <Situacao s="pendente">Presença baixa</Situacao>}
            </div>
            {b.status === "ativa" && t.proxima && (
              <div className="agenda-item !bg-cor-leve">
                <time>{horaDe(t.proxima.inicio)}</time>
                <div><strong>{t.proxima.tema ?? `Aula ${t.proxima.numero}`}</strong><span>{[nomeDoDia(diaDe(t.proxima.inicio), agora), t.online ? "On-line" : t.local].filter(Boolean).join(", ")}</span></div>
              </div>
            )}
            <div className="numeros">
              <div className="numero"><strong>{b.frequencia_pct === null ? "–" : `${Math.round(b.frequencia_pct)}%`}</strong><span>presença</span></div>
              <div className="numero"><strong>{feitas}</strong><span>de {b.total_aulas} aulas</span></div>
            </div>
          </section>
        );
      })}
      {lista.some((t) => t.ensina) && (
        <section className="bloco-app">
          <h2>Você ensina</h2>
          <div className="toques">
            {lista.filter((t) => t.ensina).map((t) => (
              <Link key={t.id} href={`/app/escola/turma/${t.id}`} className="toque">
                <span className="ladrilho"><Icone nome="escola" cheio /></span>
                <div><strong>{t.nome}</strong><small>{t.encerrada ? "Encerrada" : t.proxima ? `${nomeDoDia(diaDe(t.proxima.inicio), agora)}, ${horaDe(t.proxima.inicio)}` : t.nivel}</small></div>
                <Icone nome="ir" />
              </Link>
            ))}
          </div>
        </section>
      )}
      {!lista.length && <Vazio>Você não está em nenhuma turma</Vazio>}
    </Tela>
  );
}
