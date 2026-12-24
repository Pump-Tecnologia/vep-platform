import { Suspense } from "react";
import Link from "next/link";
import { Acao } from "@/components/acao";
import { Dia } from "@/components/app/capa";
import { Folha } from "@/components/app/folha";
import { Responder } from "@/components/app/responder";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { meusMinisterios } from "@/lib/ministerios/acesso";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cancelarTroca, pedirTroca, responderTroca } from "@/modulos/ministerios/acoes";
import { responderConvocacao } from "@/modulos/ministerios/acoes-culto";
import { agoraIso } from "@/modulos/ministerios/ui";

export const metadata = { title: "Minha escala" };

export default function Page() {
  return <Suspense fallback={<Carregando />}><MinhaEscala /></Suspense>;
}

type Comp = { id: string; titulo: string; inicio: string; ministerios: { nome: string; permite_troca: boolean } };
type Pessoa = { nome: string };
const quando = (iso: string) => `${semanaCheia(diaDe(iso))}, ${horaDe(iso)}`;

async function MinhaEscala() {
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const [ministerios, { data: escalas }, { data: trocas }] = await Promise.all([
    meusMinisterios(u.pessoaId),
    db.from("escalas")
      .select("id, status, funcao_id, ministerio_funcoes(nome), compromissos!inner(id, titulo, inicio, escala_status, cancelado, ministerios(nome, permite_troca))")
      .eq("pessoa_id", u.pessoaId).eq("compromissos.escala_status", "publicada").eq("compromissos.cancelado", false).gte("compromissos.inicio", agoraIso()),
    // Trocas: pedidas pra mim e as que eu abri
    db.from("trocas")
      .select("id, status, motivo, solicitante_id, substituto_id, escala_id, solicitante:pessoas!trocas_solicitante_id_fkey(nome), substituto:pessoas!trocas_substituto_id_fkey(nome), escalas(ministerio_funcoes(nome), compromissos(titulo, inicio))")
      .or(`solicitante_id.eq.${u.pessoaId},substituto_id.eq.${u.pessoaId}`).in("status", ["aguardando_substituto", "aguardando_lider"]),
  ]);
  const lista = (escalas ?? [])
    .map((e) => ({ ...e, c: e.compromissos as unknown as Comp, funcao: (e.ministerio_funcoes as unknown as Pessoa).nome }))
    .sort((a, b) => a.c.inicio.localeCompare(b.c.inicio));
  const pedidasPraMim = (trocas ?? []).filter((t) => t.substituto_id === u.pessoaId && t.status === "aguardando_substituto");
  const trocaAberta = new Map((trocas ?? []).filter((t) => t.solicitante_id === u.pessoaId).map((t) => [t.escala_id, t]));

  // Quem pode me substituir: mesma função e ativo
  const funcoes = [...new Set(lista.map((e) => e.funcao_id))];
  const { data: aptos } = funcoes.length
    ? await db.from("membro_funcoes").select("funcao_id, pessoa_id, pessoas(nome), ministerio_membros!inner(status)")
        .in("funcao_id", funcoes).eq("ministerio_membros.status", "ativo").neq("pessoa_id", u.pessoaId)
    : { data: [] };

  return (
    <>
      <Cabecalho titulo="Minha escala" voltar="/app/ministerios">
        <Acao href="/app/disponibilidade" icone="disponibilidade" rotulo="Dias que não posso" tom="faixa" />
      </Cabecalho>

      {pedidasPraMim.map((t) => {
        const e = t.escalas as unknown as { ministerio_funcoes: Pessoa; compromissos: { titulo: string; inicio: string } };
        return (
          <div key={t.id} className="toque">
            <Dia data={e.compromissos.inicio} />
            <div><strong>{(t.solicitante as unknown as Pessoa).nome} pediu troca</strong><small>{e.ministerio_funcoes.nome}, {quando(e.compromissos.inicio)}</small>{t.motivo && <small>{t.motivo}</small>}</div>
            <form action={responderTroca} className="flex gap-2">
              <input type="hidden" name="trocaId" value={t.id} />
              <button name="resposta" value="recusar" className="redondo claro" aria-label="Não posso"><Icone nome="fechar" /></button>
              <button name="resposta" value="aceitar" className="redondo" aria-label="Assumo"><Icone nome="salvar" /></button>
            </form>
          </div>
        );
      })}

      {lista.map((e, n) => {
        const troca = trocaAberta.get(e.id);
        const subs = e.c.ministerios.permite_troca && e.status !== "recusado" && !troca ? (aptos ?? []).filter((a) => a.funcao_id === e.funcao_id) : [];
        return (
          <article key={e.id} className={`servico ${n === 0 ? "preto" : ""}`}>
            <div>
              <Dia data={e.c.inicio} grande claro={n === 0} />
              <div className="flex items-center gap-2">
                {e.status === "confirmado" && <span className="etiqueta"><Icone nome="salvar" />Confirmado</span>}
                {e.status === "recusado" && <span className="etiqueta"><Icone nome="fechar" />Não vou</span>}
                {subs.length > 0 && (
                  <Folha rotulo="Pedir troca" classe="redondo claro" botao={<Icone nome="trocar" />}>
                    <h2 className="px-1 text-xl font-semibold">Trocar com quem?</h2>
                    <form action={pedirTroca} className="flex flex-col gap-3">
                      <input type="hidden" name="escalaId" value={e.id} />
                      <select name="substitutoId" required aria-label="Quem assume" className="campo w-full">
                        {subs.map((s) => <option key={s.pessoa_id} value={s.pessoa_id}>{(s.pessoas as unknown as Pessoa).nome}</option>)}
                      </select>
                      <label className="rotulado"><span className="px-1">Motivo</span><textarea name="motivo" maxLength={300} rows={2} className="campo" /></label>
                      <button className="pilula preta"><span>Pedir troca</span><span><Icone nome="ir" /></span></button>
                    </form>
                  </Folha>
                )}
                {e.status === "pendente" && <Responder acao={responderConvocacao} id={e.id} resposta={null} />}
              </div>
            </div>
            <Link href={`/app/compromissos/${e.c.id}`}><strong>{e.funcao}</strong><small>{quando(e.c.inicio)}, {e.c.titulo}{ministerios.length > 1 && `, ${e.c.ministerios.nome}`}</small></Link>
            {troca && (
              <form action={cancelarTroca} className="flex items-center gap-3 px-1.5">
                <input type="hidden" name="trocaId" value={troca.id} />
                <Avatar nome={(troca.substituto as unknown as Pessoa).nome} />
                <div className="min-w-0 flex-1"><b className="block font-semibold">{(troca.substituto as unknown as Pessoa).nome}</b><small>{troca.status === "aguardando_substituto" ? "Troca sem resposta" : "Troca com a liderança"}</small></div>
                <button className="redondo claro" aria-label="Cancelar troca"><Icone nome="fechar" /></button>
              </form>
            )}
          </article>
        );
      })}
      {!lista.length && !pedidasPraMim.length && <Vazio>Nenhuma escala publicada</Vazio>}
    </>
  );
}
