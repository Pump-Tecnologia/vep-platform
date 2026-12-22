import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { turmasQueEnsino } from "@/lib/escola/acesso";
import { pode } from "@/lib/permissoes";
import { gerarAulas, salvarChamada } from "@/modulos/celulas/acoes-crescimento";
import { FormMatricula } from "@/modulos/celulas/form-crescimento";
import { Cabecalho, agoraMs, quando } from "@/modulos/celulas/ui";

/** Chamada e alunos. O professor abre no app; a gestão da escola abre no painel. */
export async function Turma({ id, ambiente, aula: aulaParam }: { id: string; ambiente: "app" | "painel"; aula?: string | string[] }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const { data: t } = await db.from("escola_turmas").select("id, nome, igreja_id, fuso").eq("id", id).maybeSingle();
  if (!t) notFound();
  const painel = ambiente === "painel";
  const ensino = (await turmasQueEnsino(u.pessoaId)).includes(id);
  if (painel ? !pode(u.permissoes, t.igreja_id, ["escola.ver", "escola.editar"]) : !ensino) notFound();
  const edita = ensino || pode(u.permissoes, t.igreja_id, "escola.editar");

  const [{ data: aulas }, { data: boletim }] = await Promise.all([
    db.from("escola_aulas").select("id, numero, inicio, tema").eq("turma_id", id).order("numero"),
    db.from("escola_boletim").select("matricula_id, presencas, faltas, frequencia_pct, status, pessoas:pessoa_id(nome)").eq("turma_id", id),
  ]);
  const agora = agoraMs();
  const passadas = (aulas ?? []).filter((a) => new Date(a.inicio).getTime() <= agora + 3 * 3600e3);
  const aula = (aulas ?? []).find((a) => a.id === aulaParam) ?? passadas.at(-1);
  const { data: pres } = aula ? await db.from("escola_presencas").select("matricula_id, presente").eq("aula_id", aula.id) : { data: [] };
  const presente = new Map((pres ?? []).map((p) => [p.matricula_id, p.presente]));
  type B = { matricula_id: string; presencas: number; faltas: number; frequencia_pct: number | null; status: string; pessoas: { nome: string } };
  const alunos = ((boletim ?? []) as unknown as B[]).sort((a, b) => a.pessoas.nome.localeCompare(b.pessoas.nome));

  return (
    <>
      <Cabecalho titulo={t.nome} voltar={painel ? "/painel/escola" : "/app/escola"} />
      {(aulas ?? []).length === 0 && edita ? (
        <form action={gerarAulas}>
          <input type="hidden" name="turmaId" value={t.id} />
          <button className="rounded-lg bg-slate-900 px-3 py-2 text-white">Gerar calendário de aulas</button>
        </form>
      ) : (
        <p className="text-sm text-slate-600">{passadas.length} de {(aulas ?? []).length} aulas dadas</p>
      )}
      {aula && edita && (
        <form action={salvarChamada} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
          <input type="hidden" name="aulaId" value={aula.id} />
          <h2 className="font-medium">Chamada · aula {aula.numero} · {quando(aula.inicio, t.fuso)}</h2>
          {alunos.filter((a) => a.status === "ativa").map((a) => (
            <label key={a.matricula_id} className="flex items-center gap-2">
              <input type="checkbox" name="presente" value={a.matricula_id} defaultChecked={presente.get(a.matricula_id) ?? false} />
              {a.pessoas.nome}
            </label>
          ))}
          <button className="rounded-lg bg-slate-900 py-2 text-white">Salvar chamada</button>
        </form>
      )}
      <section className="flex flex-col gap-1 text-sm">
        <h2 className="font-medium">Alunos</h2>
        {alunos.map((a) => (
          <p key={a.matricula_id} className={`flex justify-between rounded-lg border bg-white p-2 ${a.faltas >= 2 ? "border-amber-300" : "border-slate-200"}`}>
            <span>{a.pessoas.nome}</span>
            <span>{a.faltas} faltas · {a.frequencia_pct ?? "–"}%</span>
          </p>
        ))}
        {edita && <FormMatricula turmaId={t.id} />}
      </section>
    </>
  );
}
