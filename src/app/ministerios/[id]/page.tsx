import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ministerioDaPagina } from "@/lib/ministerios/acesso";
import { criarCompromisso, gerarAgenda, montarPeriodo } from "../acoes";
import { Cabecalho, Cartao, Selo, agoraIso, botao, botaoSec, campo, quando } from "../ui";

export default function Page({ params }: PageProps<"/ministerios/[id]">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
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
  const { m, lider } = await ministerioDaPagina(id);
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
      ? db.from("eventos").select("id, nome").eq("igreja_id", m.igreja_id).neq("status", "cancelado").gte("fim", agoraIso())
      : Promise.resolve({ data: [] as { id: string; nome: string }[] }),
  ]);
  const vagas = (funcoes ?? []).reduce((s, f) => s + f.vagas_padrao, 0);
  const visiveis = (compromissos ?? []).filter((c) => lider || c.escala_status === "publicada" || c.tipo === "ensaio");

  return (
    <>
      <Cabecalho titulo={m.nome} voltar="/ministerios" />
      <nav className="flex flex-wrap gap-2 text-sm">
        {lider && (
          <Link href={`/ministerios/${id}/membros`} className={botaoSec}>
            Membros
          </Link>
        )}
        {m.usa_repertorio && (
          <Link href={`/ministerios/${id}/musicas`} className={botaoSec}>
            Músicas
          </Link>
        )}
        {lider && (
          <Link href={`/ministerios/${id}/configuracoes`} className={botaoSec}>
            Funções e agenda fixa
          </Link>
        )}
      </nav>

      {lider && (
        <Cartao>
          <h2 className="mb-1 font-semibold">Montar escala</h2>
          <p className="mb-3 text-sm text-slate-600">
            O app preenche as vagas vazias por rodízio (quem tocou menos primeiro), pulando quem marcou que não pode, quem já está em outro
            ministério no mesmo horário e quem passou de {m.max_escalas_mes} escalas/mês. Depois você ajusta culto a culto.
          </p>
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
            <button className={botao}>Montar semana</button>
          </form>
          <form action={montarPeriodo} className="mt-2 flex flex-wrap items-center gap-2">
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
            <button className={botaoSec}>Montar mês</button>
          </form>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-slate-600">Marcar ensaio ou evento</summary>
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
              <button className={`${botao} col-span-2`}>Criar</button>
            </form>
          </details>
          <form action={gerarAgenda} className="mt-2">
            <input type="hidden" name="ministerioId" value={id} />
            <button className="text-xs text-slate-500 underline">Atualizar agenda fixa (próximos 60 dias)</button>
          </form>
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
                href={`/ministerios/compromissos/${c.id}`}
                className={`flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 ${c.cancelado ? "opacity-50" : ""}`}
              >
                <span>
                  <span className="block font-medium">
                    {c.titulo} {c.cancelado && "(cancelado)"}
                  </span>
                  <span className="text-sm text-slate-500">{quando(c.inicio)}</span>
                </span>
                {c.tipo !== "ensaio" && (
                  <span className="flex flex-col items-end gap-1 text-xs text-slate-500">
                    {lider && <Selo s={c.escala_status} />}
                    <span>
                      {ok}/{Math.max(vagas, ativos)} confirmados
                    </span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
        {!visiveis.length && <p className="text-slate-500">Nada na agenda. {lider && "Cadastre a agenda fixa em Funções e agenda fixa."}</p>}
      </ul>
    </>
  );
}
