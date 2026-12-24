import { Carregando } from "@/components/ui";
import { Acao, AcaoAbre } from "@/components/acao";
import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ministerioDoPainel } from "@/lib/ministerios/acesso";
import { criarCompromisso, gerarAgenda, montarPeriodo } from "@/modulos/ministerios/acoes";
import { Cartao, Selo, agoraIso, campo, quando } from "@/modulos/ministerios/ui";

export default function Page({ params }: PageProps<"/painel/ministerios/[id]/agenda">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Painel params={params} />
    </Suspense>
  );
}

const hojeISO = () => new Date(agoraIso()).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

function mesesOpcoes() {
  const agora = new Date(agoraIso());
  return [0, 1, 2].map((i) => {
    const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() + i, 1));
    return {
      valor: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
      nome: d.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }),
    };
  });
}

async function Painel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { m, edita: lider } = await ministerioDoPainel(id);
  const db = supabaseAdmin();
  const ate = new Date(Date.parse(agoraIso()) + 60 * 86_400_000).toISOString();

  let q = db
    .from("compromissos")
    .select("id, tipo, titulo, inicio, escala_status, repertorio_status, cancelado, escalas(status)")
    .eq("ministerio_id", id)
    .gte("inicio", agoraIso())
    .lte("inicio", ate)
    .order("inicio");
  if (!lider) q = q.eq("cancelado", false);
  const [{ data: compromissos }, { data: funcoes }, { data: eventos }] = await Promise.all([
    q,
    db.from("ministerio_funcoes").select("vagas_padrao").eq("ministerio_id", id).eq("ativa", true),
    lider
      ? db.from("eventos").select("id, nome").eq("igreja_id", m.igreja_id).neq("status", "cancelado").or(`fim.is.null,fim.gte.${agoraIso()}`)
      : Promise.resolve({ data: [] as { id: string; nome: string }[] }),
  ]);
  const vagas = (funcoes ?? []).reduce((s, f) => s + f.vagas_padrao, 0);
  const visiveis = compromissos ?? [];

  return (
    <>
      {lider && (
        <Cartao>
          <h2 className="mb-3 font-semibold">Montar escala</h2>
          <div className="flex flex-wrap gap-x-10 gap-y-3">
          <form action={montarPeriodo} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="ministerioId" value={id} />
            <input type="hidden" name="periodo" value="semana" />
            <label className="flex items-center gap-1 text-sm">
              Semana a partir de
              <input type="date" name="inicio" required defaultValue={hojeISO()} className={campo} />
            </label>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" name="publicar" value="1" /> já publicar
            </label>
            <Acao icone="automatico" rotulo="Montar semana" />
          </form>
          <form action={montarPeriodo} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="ministerioId" value={id} />
            <input type="hidden" name="periodo" value="mes" />
            <select name="mes" className={campo}>
              {mesesOpcoes().map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.nome}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" name="publicar" value="1" /> já publicar
            </label>
            <Acao icone="automatico" rotulo="Montar mês" tom="suave" />
          </form>
          </div>
          <div className="mt-4 flex items-start gap-2">
          <details className="text-sm">
            <AcaoAbre icone="mais" rotulo="Marcar ensaio ou evento" />
            <form action={criarCompromisso} className="mt-2 grid grid-cols-2 gap-2">
              <input type="hidden" name="ministerioId" value={id} />
              <select name="tipo" className={campo} defaultValue="ensaio">
                <option value="culto">Culto</option>
                <option value="ensaio">Ensaio</option>
                <option value="evento">Evento</option>
                <option value="outro">Outro</option>
              </select>
              <input name="titulo" required placeholder="Título" className={campo} />
              <input type="date" name="data" required className={campo} />
              <input type="time" name="hora" required className={campo} />
              <input type="number" name="duracaoMin" defaultValue={120} min={15} className={campo} aria-label="Duração (min)" />
              <input name="local" placeholder="Local" className={campo} />
              {!!eventos?.length && (
                <select name="eventoId" className={`${campo} col-span-2`} defaultValue="">
                  <option value="">Sem evento ligado</option>
                  {eventos.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome}
                    </option>
                  ))}
                </select>
              )}
              <Acao icone="salvar" rotulo="Criar" />
            </form>
          </details>
          <form action={gerarAgenda}>
            <input type="hidden" name="ministerioId" value={id} />
            <Acao icone="atualizar" rotulo="Atualizar agenda fixa" tom="suave" />
          </form>
          </div>
        </Cartao>
      )}

      <h2 className="font-semibold">Agenda</h2>
      <ul className="flex flex-col gap-2">
        {visiveis.map((c) => {
          const esc = (c.escalas ?? []) as { status: string }[];
          const ok = esc.filter((e) => e.status === "confirmado").length;
          const ativos = esc.filter((e) => e.status !== "recusado").length;
          return (
            <li key={c.id}>
              <Link
                href={`/painel/ministerios/${id}/compromissos/${c.id}`}
                className={`flex items-center justify-between gap-2 rounded-xl superficie px-5 py-4 ${c.cancelado ? "opacity-50" : ""}`}
              >
                <span>
                  <span className="block font-medium">
                    {c.titulo} {c.cancelado && "(cancelado)"}
                  </span>
                  <span className="text-sm text-suave">{quando(c.inicio)}</span>
                </span>
                {c.tipo !== "ensaio" && (
                  <span className="flex flex-col items-end gap-1 text-xs text-suave">
                    <Selo s={c.escala_status} />
                    <span>
                      {ok}/{Math.max(vagas, ativos)} confirmados
                    </span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
        {!visiveis.length && <p className="text-suave">Nada na agenda.</p>}
      </ul>
    </>
  );
}
