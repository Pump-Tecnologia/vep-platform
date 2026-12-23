import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { escopoNaCelula } from "@/lib/celulas/acesso";
import { botaoSec } from "@/components/ui";
import { brl } from "@/lib/format";
import { cancelarEncontro, confirmarAnfitriao, removerPessoa } from "./acoes";
import { FormAdicionarPessoa } from "./formularios";
import { Cabecalho, Numero, agoraMs, quando } from "./ui";

const FUNCAO: Record<string, string> = {
  lider: "Líder",
  lider_treinamento: "Líder em treinamento",
  anfitriao: "Anfitrião",
  membro: "Membro",
  frequentador: "Frequentador",
};

/** A célula por dentro: o líder abre no app, a supervisão abre no painel. */
export async function Celula({ id, ambiente, relatorio }: { id: string; ambiente: "app" | "painel"; relatorio?: string | string[] }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const u = await exigirLogin();
  const escopo = await escopoNaCelula(u, id, ambiente);
  // Notificação de supervisor aponta pro app: leva pro lugar certo
  if (!escopo && ambiente === "app" && (await escopoNaCelula(u, id, "painel"))) redirect(`/painel/celulas/${id}`);
  const edita = escopo !== "leitura";
  const base = ambiente === "painel" ? "/painel/celulas" : "/app/celula";
  if (!escopo) notFound();

  const db = supabaseAdmin();
  const [{ data: c }, { data: ind }, { data: pessoas }, { data: encontros }] = await Promise.all([
    db.from("celulas").select("id, nome, fuso, dia_semana, horario, bairro, cidade, estruturas(nome, nivel)").eq("id", id).single(),
    db.from("celulas_indicadores").select("*").eq("celula_id", id).maybeSingle(),
    db.from("celula_participantes").select("funcao, pessoas(id, nome, telefone)").eq("celula_id", id).is("ate", null),
    db.from("encontros")
      .select("id, inicio, status, anfitriao_confirmado, total_presentes, total_visitantes, decisoes, oferta_centavos, estudo_id, estudos(titulo)")
      .eq("celula_id", id)
      .gte("inicio", new Date(agoraMs() - 56 * 864e5).toISOString())
      .order("inicio", { ascending: false }),
  ]);
  if (!c) notFound();

  const agora = agoraMs();
  const futuros = (encontros ?? []).filter((e) => new Date(e.inicio).getTime() > agora && e.status === "previsto").reverse();
  const passados = (encontros ?? []).filter((e) => new Date(e.inicio).getTime() <= agora || e.status !== "previsto");
  const dia = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"][c.dia_semana];
  const estrutura = c.estruturas as unknown as { nome: string } | null;
  type P = { funcao: string; pessoas: { id: string; nome: string; telefone: string | null } };
  const ordem = Object.keys(FUNCAO);
  const lista = ((pessoas ?? []) as unknown as P[]).sort(
    (a, b) => ordem.indexOf(a.funcao) - ordem.indexOf(b.funcao) || a.pessoas.nome.localeCompare(b.pessoas.nome),
  );

  return (
    <>
      <Cabecalho titulo={c.nome} voltar={ambiente === "painel" ? base : undefined} />
      {ambiente === "app" && (
        <nav className="flex gap-2">
          <Link href="/app/celula/acompanhamentos" className={botaoSec}>Pra acompanhar</Link>
          <Link href="/app/celula/discipulado" className={botaoSec}>Meus discípulos</Link>
        </nav>
      )}
      <p className="text-sm text-slate-600">
        {dia}, {c.horario.slice(0, 5)} · {[c.bairro, c.cidade].filter(Boolean).join(", ") || "endereço não cadastrado"}
        {estrutura && ` · ${estrutura.nome}`}
      </p>
      {relatorio === "ok" && <p className="rounded-xl bg-emerald-50 p-3 text-emerald-800">Relatório enviado. Valeu! 🙌</p>}

      <section className="grid grid-cols-3 gap-2">
        <Numero rotulo="Membros" valor={ind?.membros ?? 0} />
        <Numero rotulo="Média (8 sem.)" valor={ind?.media_presentes ?? "–"} />
        <Numero rotulo="Visitantes" valor={ind?.visitantes_8s ?? 0} />
        <Numero rotulo="Decisões" valor={ind?.decisoes_8s ?? 0} />
        <Numero rotulo="Frequentadores" valor={ind?.frequentadores ?? 0} />
        <Numero rotulo="Atrasados" valor={ind?.relatorios_atrasados ?? 0} alerta={(ind?.relatorios_atrasados ?? 0) > 0} />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Próximos encontros</h2>
        {futuros.length === 0 && <p className="text-sm text-slate-500">Nenhum agendado.</p>}
        {futuros.slice(0, 3).map((e) => (
          <div key={e.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium">{quando(e.inicio, c.fuso)}</span>
              {e.estudo_id ? (
                <Link href={`/app/estudos/${e.estudo_id}`} className="text-sky-700">
                  {(e.estudos as unknown as { titulo: string } | null)?.titulo}
                </Link>
              ) : (
                <span className="text-slate-500">Estudo não publicado</span>
              )}
            </div>
            {edita && <div className="mt-2 flex gap-2">
              {!e.anfitriao_confirmado ? (
                <form action={confirmarAnfitriao}>
                  <input type="hidden" name="encontroId" value={e.id} />
                  <button className="rounded-lg bg-slate-900 px-3 py-1.5 text-white">Confirmar anfitrião</button>
                </form>
              ) : (
                <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-emerald-800">Anfitrião ok</span>
              )}
              <form action={cancelarEncontro}>
                <input type="hidden" name="encontroId" value={e.id} />
                <button className="rounded-lg border border-slate-300 px-3 py-1.5">Não vai ter</button>
              </form>
            </div>}
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Últimos encontros</h2>
        {passados.map((e) =>
          e.status === "previsto" ? (
            <Link key={e.id} href={`${base}/relatorio/${e.id}`}
              className="flex justify-between rounded-xl border border-red-200 bg-red-50 p-3 text-sm">
              <span>{quando(e.inicio, c.fuso)}</span>
              <span className="font-medium text-red-700">{edita ? "Enviar relatório →" : "Sem relatório"}</span>
            </Link>
          ) : (
            <Link key={e.id} href={`${base}/relatorio/${e.id}`}
              className="flex justify-between rounded-xl border border-slate-200 bg-white p-3 text-sm">
              <span>{quando(e.inicio, c.fuso)}</span>
              <span className="text-slate-600">
                {e.status === "cancelado"
                  ? "Cancelado"
                  : `${e.total_presentes} presentes · ${e.total_visitantes} visit. · ${e.decisoes} dec.${e.oferta_centavos != null ? ` · ${brl(e.oferta_centavos)}` : ""}`}
              </span>
            </Link>
          ),
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Pessoas ({lista.length})</h2>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {lista.map((p) => (
            <li key={p.pessoas.id} className="flex items-center justify-between p-3 text-sm">
              <span>{p.pessoas.nome}</span>
              <span className="flex items-center gap-3 text-slate-500">
                {FUNCAO[p.funcao]}
                {p.pessoas.telefone && (
                  <a href={`https://wa.me/55${p.pessoas.telefone}`} className="text-emerald-700" target="_blank" rel="noreferrer">
                    WhatsApp
                  </a>
                )}
                {edita && p.funcao !== "lider" && (
                  <form action={removerPessoa}>
                    <input type="hidden" name="celulaId" value={c.id} />
                    <input type="hidden" name="pessoaId" value={p.pessoas.id} />
                    <button className="text-slate-400 hover:text-red-700" aria-label={`Tirar ${p.pessoas.nome} da célula`} title="Tirar da célula">✕</button>
                  </form>
                )}
              </span>
            </li>
          ))}
        </ul>
        {edita && <FormAdicionarPessoa celulaId={c.id} />}
      </section>
    </>
  );
}
