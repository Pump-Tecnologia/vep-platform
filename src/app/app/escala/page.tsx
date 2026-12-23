import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { meusMinisterios } from "@/lib/ministerios/acesso";
import { cancelarTroca, pedirTroca, responderEscala, responderTroca } from "@/modulos/ministerios/acoes";
import { Cabecalho, Cartao, Selo, agoraIso, botao, botaoSec, campo, quando } from "@/modulos/ministerios/ui";

export const metadata = { title: "Minha escala" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <MinhaEscala />
    </Suspense>
  );
}

type Comp = { id: string; titulo: string; inicio: string; ministerios: { nome: string; permite_troca: boolean } };

async function MinhaEscala() {
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const ministerios = await meusMinisterios(u.pessoaId);
  const { data: escalas } = await db
    .from("escalas")
    .select("id, status, funcao_id, ministerio_funcoes(nome), compromissos!inner(id, titulo, inicio, escala_status, cancelado, ministerios(nome, permite_troca))")
    .eq("pessoa_id", u.pessoaId)
    .eq("compromissos.escala_status", "publicada")
    .eq("compromissos.cancelado", false)
    .gte("compromissos.inicio", agoraIso());
  const lista = (escalas ?? [])
    .map((e) => ({ ...e, c: e.compromissos as unknown as Comp, funcao: (e.ministerio_funcoes as unknown as { nome: string }).nome }))
    .sort((a, b) => a.c.inicio.localeCompare(b.c.inicio));

  // Trocas: pedidas pra mim e as que eu abri
  const { data: trocas } = await db
    .from("trocas")
    .select("id, status, motivo, solicitante_id, substituto_id, escala_id, solicitante:pessoas!trocas_solicitante_id_fkey(nome), substituto:pessoas!trocas_substituto_id_fkey(nome), escalas(ministerio_funcoes(nome), compromissos(titulo, inicio))")
    .or(`solicitante_id.eq.${u.pessoaId},substituto_id.eq.${u.pessoaId}`)
    .in("status", ["aguardando_substituto", "aguardando_lider"]);
  const pedidasPraMim = (trocas ?? []).filter((t) => t.substituto_id === u.pessoaId && t.status === "aguardando_substituto");
  const trocaAberta = new Map((trocas ?? []).filter((t) => t.solicitante_id === u.pessoaId).map((t) => [t.escala_id, t]));

  // Quem pode me substituir: mesma função, ativo, não escalado no dia
  const funcoes = [...new Set(lista.map((e) => e.funcao_id))];
  const { data: aptos } = funcoes.length
    ? await db
        .from("membro_funcoes")
        .select("funcao_id, pessoa_id, pessoas(nome), ministerio_membros!inner(status)")
        .in("funcao_id", funcoes)
        .eq("ministerio_membros.status", "ativo")
        .neq("pessoa_id", u.pessoaId)
    : { data: [] };

  return (
    <>
      <Cabecalho titulo="Minha escala">
        <Link href="/app/disponibilidade" className={botaoSec}>Dias que não posso</Link>
      </Cabecalho>
      {ministerios.some((m) => m.usa_repertorio) && (
        <nav className="flex flex-wrap gap-3 text-sm">
          {ministerios.filter((m) => m.usa_repertorio).map((m) => (
            <Link key={m.id} href={`/app/musicas/${m.id}`} className="text-slate-600 underline">Músicas do {m.nome}</Link>
          ))}
        </nav>
      )}

      {pedidasPraMim.map((t) => {
        const e = t.escalas as unknown as { ministerio_funcoes: { nome: string }; compromissos: { titulo: string; inicio: string } };
        return (
          <Cartao key={t.id} className="border-amber-200 bg-amber-50">
            <p>
              <b>{(t.solicitante as unknown as { nome: string }).nome}</b> pediu pra você assumir <b>{e.ministerio_funcoes.nome}</b> em{" "}
              {e.compromissos.titulo} ({quando(e.compromissos.inicio)}).
            </p>
            {t.motivo && <p className="text-sm text-slate-600">“{t.motivo}”</p>}
            <form action={responderTroca} className="mt-3 flex gap-2">
              <input type="hidden" name="trocaId" value={t.id} />
              <button name="resposta" value="aceitar" className={botao}>
                Assumo
              </button>
              <button name="resposta" value="recusar" className={botaoSec}>
                Não posso
              </button>
            </form>
          </Cartao>
        );
      })}

      {lista.map((e) => {
        const troca = trocaAberta.get(e.id);
        const subs = (aptos ?? []).filter((a) => a.funcao_id === e.funcao_id);
        return (
          <Cartao key={e.id}>
            <div className="flex items-start justify-between gap-2">
              <Link href={`/app/compromissos/${e.c.id}`}>
                <span className="block font-semibold">{e.c.titulo}</span>
                <span className="text-sm text-slate-500">
                  {quando(e.c.inicio)} · {e.c.ministerios.nome} · {e.funcao}
                </span>
              </Link>
              <Selo s={e.status} />
            </div>

            {e.status === "pendente" && (
              <form action={responderEscala} className="mt-3 flex flex-wrap gap-2">
                <input type="hidden" name="escalaId" value={e.id} />
                <button name="resposta" value="confirmar" className={botao}>
                  Confirmo
                </button>
                <input name="motivo" placeholder="Motivo (se não puder)" className={`${campo} flex-1 text-sm`} />
                <button name="resposta" value="recusar" className={botaoSec}>
                  Não posso
                </button>
              </form>
            )}

            {e.status !== "recusado" &&
              (troca ? (
                <form action={cancelarTroca} className="mt-3 flex items-center gap-2 text-sm text-slate-600">
                  <input type="hidden" name="trocaId" value={troca.id} />
                  Troca com {(troca.substituto as unknown as { nome: string }).nome}:{" "}
                  {troca.status === "aguardando_substituto" ? "esperando resposta" : "esperando a liderança"}
                  <button className="underline">cancelar</button>
                </form>
              ) : (
                subs.length > 0 &&
                e.c.ministerios.permite_troca && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer text-slate-600">Pedir troca</summary>
                    <form action={pedirTroca} className="mt-2 flex flex-wrap gap-2">
                      <input type="hidden" name="escalaId" value={e.id} />
                      <select name="substitutoId" required className={campo}>
                        {subs.map((s) => (
                          <option key={s.pessoa_id} value={s.pessoa_id}>
                            {(s.pessoas as unknown as { nome: string }).nome}
                          </option>
                        ))}
                      </select>
                      <input name="motivo" placeholder="Motivo" className={`${campo} flex-1`} />
                      <button className={botaoSec}>Pedir</button>
                    </form>
                  </details>
                )
              ))}
          </Cartao>
        );
      })}
      {!lista.length && !pedidasPraMim.length && <p className="text-slate-500">Nenhuma escala publicada pra você.</p>}
    </>
  );
}
