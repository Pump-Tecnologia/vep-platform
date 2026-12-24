import { Carregando } from "@/components/ui";
import { Acao, AcaoAbre } from "@/components/acao";
import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { diaDe, horaDe, numeroDoDia, semanaCurta } from "@/lib/app/datas";
import { meusMinisterios } from "@/lib/ministerios/acesso";
import { cancelarTroca, pedirTroca, responderEscala, responderTroca } from "@/modulos/ministerios/acoes";
import { Cabecalho, Cartao, Estado, agoraIso, campo, quando } from "@/modulos/ministerios/ui";

export const metadata = { title: "Escala" };

export default function Page() {
  return (
    <Suspense fallback={<Carregando />}>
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
      <Cabecalho titulo="Escala">
        <Acao href="/app/disponibilidade" icone="disponibilidade" rotulo="Dias que não posso" tom="faixa" />
        {ministerios.filter((m) => m.usa_repertorio).map((m) => <Acao key={m.id} href={`/app/musicas/${m.id}`} icone="musicas" rotulo={`Músicas do ${m.nome}`} tom="faixa" />)}
      </Cabecalho>

      {pedidasPraMim.map((t) => {
        const e = t.escalas as unknown as { ministerio_funcoes: { nome: string }; compromissos: { titulo: string; inicio: string } };
        return (
          <Cartao key={t.id} className="!bg-atencao-leve">
            <p>
              <b>{(t.solicitante as unknown as { nome: string }).nome}</b> pediu pra você assumir <b>{e.ministerio_funcoes.nome}</b> em{" "}
              {e.compromissos.titulo} ({quando(e.compromissos.inicio)}).
            </p>
            {t.motivo && <p className="text-sm text-suave">“{t.motivo}”</p>}
            <form action={responderTroca} className="mt-3 flex gap-2">
              <input type="hidden" name="trocaId" value={t.id} />
              <Acao name="resposta" value="aceitar" icone="confirmar" rotulo="Assumo" />
              <Acao name="resposta" value="recusar" icone="fechar" rotulo="Não posso" tom="suave" />
            </form>
          </Cartao>
        );
      })}

      {lista.map((e) => {
        const troca = trocaAberta.get(e.id);
        const subs = (aptos ?? []).filter((a) => a.funcao_id === e.funcao_id);
        return (
          <Cartao key={e.id}>
            <div className="flex items-center justify-between gap-2">
              <Link href={`/app/compromissos/${e.c.id}`} className="agenda-item min-w-0 flex-1 !py-0">
                <time dateTime={e.c.inicio}>{Number(numeroDoDia(diaDe(e.c.inicio)))}<small>{semanaCurta(diaDe(e.c.inicio))}</small></time>
                <div><strong>{e.c.titulo}</strong><span>{horaDe(e.c.inicio)}, {e.funcao}, {e.c.ministerios.nome}</span></div>
              </Link>
              {e.status !== "pendente" && <Estado s={e.status} />}
            </div>

            {e.status === "pendente" && (
              <form action={responderEscala} className="mt-3 flex flex-wrap gap-2">
                <input type="hidden" name="escalaId" value={e.id} />
                <Acao name="resposta" value="confirmar" icone="confirmar" rotulo="Confirmo" />
                <input name="motivo" placeholder="Motivo (se não puder)" className={`${campo} flex-1 text-sm`} />
                <Acao name="resposta" value="recusar" icone="fechar" rotulo="Não posso" tom="suave" />
              </form>
            )}

            {e.status !== "recusado" &&
              (troca ? (
                <form action={cancelarTroca} className="mt-3 flex items-center gap-2 text-sm text-suave">
                  <input type="hidden" name="trocaId" value={troca.id} />
                  Troca com {(troca.substituto as unknown as { nome: string }).nome}:{" "}
                  {troca.status === "aguardando_substituto" ? "esperando resposta" : "esperando a liderança"}
                  <Acao icone="cancelar" rotulo="Cancelar" tom="suave" />
                </form>
              ) : (
                subs.length > 0 &&
                e.c.ministerios.permite_troca && (
                  <details className="mt-3 text-sm">
                    <AcaoAbre icone="trocar" rotulo="Pedir troca" />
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
                      <Acao icone="enviar" rotulo="Pedir" tom="suave" />
                    </form>
                  </details>
                )
              ))}
          </Cartao>
        );
      })}
      {!lista.length && !pedidasPraMim.length && <p className="text-suave">Nenhuma escala publicada pra você.</p>}
    </>
  );
}
