import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { AcaoSegura } from "@/components/acao-segura";
import { Avatar } from "@/components/avatar";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { lideraMinisterio, ministerioDoApp, ministerioDoPainel, UUID } from "@/lib/ministerios/acesso";
import {
  adicionarRepertorio,
  aprovarRepertorio,
  cancelarCompromisso,
  decidirTroca,
  enviarRepertorio,
  escalar,
  publicarEscala,
  registrarPresenca,
  removerEscala,
  removerRepertorio,
  sugerirEscala,
} from "./acoes";
import { Cabecalho, Cartao, Estado, Selo, campo, quando, rotulo } from "./ui";

type Pessoa = { nome: string };

/**
 * Culto, ensaio ou evento do ministério.
 * painel = montar e publicar a escala; app = ver a escala e o repertório (o ministro do dia monta o repertório).
 */
export async function Compromisso({ id, ambiente }: { id: string; ambiente: "app" | "painel" }) {
  if (!UUID.test(id)) notFound();
  const db = supabaseAdmin();
  const { data: c } = await db
    .from("compromissos")
    .select("*, ministerios(id, nome, usa_repertorio, controla_presenca), eventos(nome, slug)")
    .eq("id", id)
    .maybeSingle();
  if (!c) notFound();
  const painel = ambiente === "painel";
  const { u, edita } = painel ? await ministerioDoPainel(c.ministerio_id) : { ...(await ministerioDoApp(c.ministerio_id)), edita: false };
  // lider = mostra os controles de gestão, que só existem no painel
  const lider = painel && edita;
  const base = painel ? `/painel/ministerios/${c.ministerio_id}/compromissos` : "/app/compromissos";
  const min = c.ministerios as unknown as { id: string; nome: string; usa_repertorio: boolean; controla_presenca: boolean };
  const ensaio = c.tipo === "ensaio";
  const dia = new Date(c.inicio).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

  // Compromisso cuja escala/repertório vale aqui (ensaio usa o do culto alvo)
  const alvoId: string | null = ensaio ? c.ensaio_para_id : c.id;
  const { data: alvo } = ensaio && alvoId
    ? await db.from("compromissos").select("titulo, inicio, escala_status").eq("id", alvoId).maybeSingle()
    : { data: null };
  const escalaVisivel = painel || (alvo ?? c).escala_status === "publicada";

  const [{ data: funcoes }, { data: escalas }, { data: membrosFuncoes }, { data: indisp }, { data: trocas }] = await Promise.all([
    db.from("ministerio_funcoes").select("id, nome, vagas_padrao").eq("ministerio_id", c.ministerio_id).eq("ativa", true).order("ordem"),
    alvoId
      ? db.from("escalas").select("id, funcao_id, pessoa_id, status, motivo_recusa, sugerida, pessoas(nome)").eq("compromisso_id", alvoId)
      : Promise.resolve({ data: [] as never[] }),
    lider
      ? db
          .from("membro_funcoes")
          .select("funcao_id, pessoa_id, pessoas(nome), ministerio_membros!inner(status)")
          .eq("ministerio_id", c.ministerio_id)
          .eq("ministerio_membros.status", "ativo")
      : Promise.resolve({ data: [] as never[] }),
    lider
      ? db.from("indisponibilidades").select("pessoa_id").lte("de", dia).gte("ate", dia).or(`ministerio_id.is.null,ministerio_id.eq.${c.ministerio_id}`)
      : Promise.resolve({ data: [] as never[] }),
    lider && !ensaio
      ? db
          .from("trocas")
          .select("id, status, solicitante:pessoas!trocas_solicitante_id_fkey(nome), substituto:pessoas!trocas_substituto_id_fkey(nome), escalas!inner(compromisso_id, ministerio_funcoes(nome))")
          .eq("escalas.compromisso_id", c.id)
          .eq("status", "aguardando_lider")
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const indisponiveis = new Set((indisp ?? []).map((i) => i.pessoa_id));
  // Quem já está escalado em outro ministério no mesmo horário
  const { data: ocupados } =
    lider && !ensaio
      ? await db
          .from("escalas")
          .select("pessoa_id, compromissos!inner(ministerio_id, inicio, fim, cancelado, ministerios(nome))")
          .neq("status", "recusado")
          .neq("compromissos.ministerio_id", c.ministerio_id)
          .eq("compromissos.cancelado", false)
          .lt("compromissos.inicio", c.fim)
          .gt("compromissos.fim", c.inicio)
      : { data: [] };
  const emOutro = new Map(
    (ocupados ?? []).map((o) => [o.pessoa_id, (o.compromissos as unknown as { ministerios: { nome: string } }).ministerios.nome]),
  );
  const escalados = new Set((escalas ?? []).map((e) => e.pessoa_id));
  const souMinistro = (escalas ?? []).some(
    (e) => e.pessoa_id === u.pessoaId && e.status !== "recusado" && /^ministr/i.test(funcoes?.find((f) => f.id === e.funcao_id)?.nome ?? ""),
  );

  const lista = (funcoes ?? []).flatMap((f) => (escalas ?? []).filter((e) => e.funcao_id === f.id).map((e) => ({ ...e, funcao: f.nome })));

  return (
    <>
      <Cabecalho titulo={c.titulo} sobre={`${quando(c.inicio)}${c.local ? `, ${c.local}` : ""}`} voltar={painel ? `/painel/ministerios/${c.ministerio_id}` : "/app/escala"}>
        {lider && !c.cancelado && (
          <form action={cancelarCompromisso}>
            <input type="hidden" name="compromissoId" value={c.id} />
            <AcaoSegura icone="cancelar" rotulo="Cancelar compromisso" tom="faixa" />
          </form>
        )}
        {!painel && (await lideraMinisterio(u.pessoaId, c.ministerio_id)) && (
          <Acao href={`/painel/ministerios/${c.ministerio_id}/compromissos/${c.id}`} icone="painel" rotulo="Gerenciar no painel" tom="faixa" />
        )}
      </Cabecalho>
      <p className="text-suave">
        {[rotulo(c.tipo), !painel && min.nome, (c.eventos as unknown as { nome: string } | null)?.nome].filter(Boolean).join(", ")}
        {c.cancelado && <b className="text-erro"> Cancelado</b>}
      </p>

      {ensaio && c.ensaio_para_id && (
        painel ? (
          <Link href={`${base}/${c.ensaio_para_id}`} className="text-sm text-suave">
            Ver escala e repertório do culto
          </Link>
        ) : alvo && (
          <Link href={`${base}/${c.ensaio_para_id}`} className="pilula preta">
            <span><strong>{alvo.titulo}</strong><small>{quando(alvo.inicio)}</small></span>
            <span><Icone nome="ir" /></span>
          </Link>
        )
      )}

      {/* ---------------- Escala ---------------- */}
      {!ensaio && !painel && (
        <section className="bloco-app">
          <h2>Escala</h2>
          {escalaVisivel ? (
            <ul className="linhas">
              {lista.map((e) => (
                <li key={e.id} className="!py-1.5">
                  <Avatar nome={(e.pessoas as unknown as Pessoa).nome} />
                  <div className={`min-w-0 flex-1 ${e.status === "recusado" ? "opacity-50" : ""}`}>
                    <strong className="block">{(e.pessoas as unknown as Pessoa).nome}</strong>
                    <span className="text-sm text-suave">{e.funcao}</span>
                  </div>
                  <Estado s={e.status} />
                </li>
              ))}
            </ul>
          ) : <p className="text-suave">Ainda não saiu</p>}
        </section>
      )}
      {!ensaio && painel && (
        <Cartao>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="flex-1 font-semibold">Escala</h2>
            {lider && <Selo s={c.escala_status} />}
          </div>
          {!escalaVisivel ? (
            <p className="text-sm text-suave">A escala ainda não foi publicada.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {(funcoes ?? []).map((f) => {
                const aqui = (escalas ?? []).filter((e) => e.funcao_id === f.id);
                const ativos = aqui.filter((e) => e.status !== "recusado").length;
                const candidatos = (membrosFuncoes ?? []).filter((mf) => mf.funcao_id === f.id && !escalados.has(mf.pessoa_id));
                if (!lider && !aqui.length) return null;
                return (
                  <li key={f.id}>
                    <div className="text-sm font-medium text-suave">
                      {f.nome}
                      {lider && ativos < f.vagas_padrao && <span className="text-atencao"> falta {f.vagas_padrao - ativos}</span>}
                    </div>
                    {aqui.map((e) => (
                      <div key={e.id} className="flex items-center justify-between gap-2 py-1">
                        <span className={e.status === "recusado" ? "text-suave line-through" : ""}>
                          {(e.pessoas as unknown as Pessoa).nome}
                          {e.motivo_recusa && <span className="text-xs text-suave"> ({e.motivo_recusa})</span>}
                        </span>
                        <span className="flex items-center gap-2">
                          {(c.escala_status === "publicada" || e.status !== "pendente") && <Selo s={e.status} />}
                          {lider && (
                            <form action={removerEscala}>
                              <input type="hidden" name="escalaId" value={e.id} />
                              <Acao icone="fechar" rotulo="Remover" tom="perigo" />
                            </form>
                          )}
                        </span>
                      </div>
                    ))}
                    {lider && !c.cancelado && candidatos.length > 0 && ativos < f.vagas_padrao && (
                      <form action={escalar} className="mt-1 flex gap-2">
                        <input type="hidden" name="compromissoId" value={c.id} />
                        <input type="hidden" name="funcaoId" value={f.id} />
                        <select name="pessoaId" className={`${campo} flex-1 py-1 text-sm`}>
                          {candidatos.map((p) => (
                            <option key={p.pessoa_id} value={p.pessoa_id}>
                              {(p.pessoas as unknown as Pessoa).nome}
                              {indisponiveis.has(p.pessoa_id) ? " (indisponível)" : ""}
                              {emOutro.has(p.pessoa_id) ? ` (já no ${emOutro.get(p.pessoa_id)})` : ""}
                            </option>
                          ))}
                        </select>
                        <Acao icone="mais" rotulo="Escalar" tom="suave" />
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {lider && !c.cancelado && (
            <div className="mt-4 flex flex-wrap gap-2">
              {c.escala_status === "rascunho" && (
                <form action={sugerirEscala}>
                  <input type="hidden" name="compromissoId" value={c.id} />
                  <Acao icone="automatico" rotulo="Preencher vagas automático" tom="suave" />
                </form>
              )}
              {c.escala_status === "rascunho" && (
                <form action={publicarEscala}>
                  <input type="hidden" name="compromissoId" value={c.id} />
                  <AcaoSegura icone="publicar" rotulo="Publicar e avisar a galera" tom="cheio" />
                </form>
              )}
            </div>
          )}
        </Cartao>
      )}

      {/* ---------------- Trocas ---------------- */}
      {!!trocas?.length && (
        <Cartao className="!bg-atencao-leve">
          <h2 className="mb-2 font-semibold">Trocas pra aprovar</h2>
          {trocas.map((t) => (
            <form key={t.id} action={decidirTroca} className="flex flex-wrap items-center gap-2 py-1">
              <input type="hidden" name="trocaId" value={t.id} />
              <span className="flex-1 text-sm">
                {(t.solicitante as unknown as Pessoa).nome} → {(t.substituto as unknown as Pessoa).nome} (
                {(t.escalas as unknown as { ministerio_funcoes: { nome: string } }).ministerio_funcoes.nome})
              </span>
              <Acao name="decisao" value="aprovar" icone="salvar" rotulo="Aprovar" />
              <Acao name="decisao" value="recusar" icone="fechar" rotulo="Recusar" tom="suave" />
            </form>
          ))}
        </Cartao>
      )}

      {/* ---------------- Repertório ---------------- */}
      {min.usa_repertorio && alvoId && escalaVisivel && (
        <Suspense fallback={null}>
          <Repertorio
            compromissoId={alvoId}
            ministerioId={c.ministerio_id}
            pessoaId={u.pessoaId}
            editavel={!ensaio && !c.cancelado && (lider || souMinistro)}
            lider={lider}
            painel={painel}
          />
        </Suspense>
      )}

      {/* ---------------- Presença (ensaio) ---------------- */}
      {ensaio && lider && min.controla_presenca && (
        <Suspense fallback={null}>
          <Presenca compromissoId={c.id} ministerioId={c.ministerio_id} esperadosEscala={alvoId ? (escalas ?? []).filter((e) => e.status !== "recusado") : null} />
        </Suspense>
      )}
    </>
  );
}

async function Repertorio(props: { compromissoId: string; ministerioId: string; pessoaId: string; editavel: boolean; lider: boolean; painel: boolean }) {
  const db = supabaseAdmin();
  const [{ data: comp }, { data: itens }, { data: musicas }] = await Promise.all([
    db.from("compromissos").select("repertorio_status").eq("id", props.compromissoId).single(),
    db
      .from("repertorio_itens")
      .select("id, ordem, tom, observacao, musicas(titulo, artista, bpm, link_cifra, link_video), ministro:pessoas(nome)")
      .eq("compromisso_id", props.compromissoId)
      .order("ordem"),
    props.editavel
      ? db.from("musicas").select("id, titulo, artista").eq("ministerio_id", props.ministerioId).eq("ativa", true).order("titulo")
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const status = comp?.repertorio_status ?? "rascunho";
  const podeEditar = props.editavel && (props.lider || status !== "aprovado");

  // No app cada música é uma linha solta, com o tom na bolinha
  const app = !props.painel;
  const botao = app ? "!h-10 !min-w-10 !px-0" : "";
  const corpo = (
    <>
      <div className={app ? "flex items-center gap-2" : "mb-3 flex items-center gap-2"}>
        <h2 className="flex-1 font-semibold">Repertório</h2>
        <Selo s={status} />
      </div>
      <ol className={`flex flex-col ${app ? "gap-3.5" : "gap-2"}`}>
        {(itens ?? []).map((i) => {
          const m = i.musicas as unknown as { titulo: string; artista: string | null; bpm: number | null; link_cifra: string | null; link_video: string | null };
          return (
            <li key={i.id} className="flex items-center justify-between gap-2">
              {app && <span className="avatar !bg-superficie !text-tinta" role="img" aria-label={i.tom ? `Tom ${i.tom}` : "Sem tom"}>{i.tom ?? <Icone nome="musicas" className="h-5 w-5" />}</span>}
              <span className={app ? "min-w-0 flex-1 pl-1" : ""}>
                <span className="font-medium">
                  {!app && `${i.ordem}. `}{m.titulo}
                </span>{" "}
                {!app && i.tom && <span className="rounded bg-cor-leve px-1.5 text-sm font-semibold">{i.tom}</span>}
                <span className="block text-xs text-suave">
                  {[m.artista, m.bpm && `${m.bpm} bpm`, !app && (i.ministro as unknown as Pessoa | null)?.nome].filter(Boolean).join(", ")}
                </span>
              </span>
              <span className="flex gap-1">
              {m.link_cifra && <Acao href={m.link_cifra} externo icone="texto" rotulo="Abrir cifra" tom="suave" className={botao} />}
              {m.link_video && <Acao href={m.link_video} externo icone="video" rotulo="Abrir vídeo" tom="suave" className={botao} />}
              {podeEditar && (
                <form action={removerRepertorio}>
                  <input type="hidden" name="compromissoId" value={props.compromissoId} />
                  <input type="hidden" name="itemId" value={i.id} />
                  <Acao icone="fechar" rotulo="Remover" tom="perigo" className={botao} />
                </form>
              )}
              </span>
            </li>
          );
        })}
        {!itens?.length && <p className="text-sm text-suave">Nenhuma música ainda.</p>}
      </ol>
      {podeEditar && (
        <>
          <form action={adicionarRepertorio} className="mt-3 flex flex-wrap gap-2">
            <input type="hidden" name="compromissoId" value={props.compromissoId} />
            <select name="musicaId" required className={`${campo} flex-1`}>
              {(musicas ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.titulo}
                  {m.artista ? `, ${m.artista}` : ""}
                </option>
              ))}
            </select>
            <input name="tom" placeholder="Tom" className={`${campo} w-20`} maxLength={4} />
            <Acao icone="mais" rotulo="Adicionar" tom="suave" />
          </form>
          <div className="mt-3 flex gap-2">
            {status === "rascunho" && !!itens?.length && (
              <form action={enviarRepertorio}>
                <input type="hidden" name="compromissoId" value={props.compromissoId} />
                <Acao icone={props.lider ? "publicar" : "enviar"} rotulo={props.lider ? "Aprovar e avisar a banda" : "Enviar pra aprovação"} />
              </form>
            )}
            {status === "enviado" && props.lider && (
              <form action={aprovarRepertorio}>
                <input type="hidden" name="compromissoId" value={props.compromissoId} />
                <AcaoSegura icone="publicar" rotulo="Aprovar e avisar a banda" tom="cheio" />
              </form>
            )}
          </div>
        </>
      )}
    </>
  );
  return app ? <section className="bloco-app">{corpo}</section> : <Cartao>{corpo}</Cartao>;
}

async function Presenca(props: {
  compromissoId: string;
  ministerioId: string;
  esperadosEscala: { pessoa_id: string; pessoas: unknown }[] | null;
}) {
  const db = supabaseAdmin();
  let esperados: { id: string; nome: string }[];
  if (props.esperadosEscala?.length) {
    esperados = props.esperadosEscala.map((e) => ({ id: e.pessoa_id, nome: (e.pessoas as Pessoa).nome }));
  } else {
    const { data } = await db.from("ministerio_membros").select("pessoa_id, pessoas(nome)").eq("ministerio_id", props.ministerioId).eq("status", "ativo");
    esperados = (data ?? []).map((m) => ({ id: m.pessoa_id, nome: (m.pessoas as unknown as Pessoa).nome }));
  }
  esperados.sort((a, b) => a.nome.localeCompare(b.nome));
  const { data: registradas } = await db.from("presencas_compromisso").select("pessoa_id, presente").eq("compromisso_id", props.compromissoId);
  const marcado = new Map((registradas ?? []).map((r) => [r.pessoa_id, r.presente]));

  return (
    <Cartao>
      <h2 className="mb-2 font-semibold">Presença no ensaio</h2>
      <form action={registrarPresenca} className="flex flex-col gap-1">
        <input type="hidden" name="compromissoId" value={props.compromissoId} />
        {esperados.map((p) => (
          <label key={p.id} className="flex items-center gap-2 py-1">
            <input type="hidden" name="esperado" value={p.id} />
            <input type="checkbox" name="presente" value={p.id} defaultChecked={marcado.get(p.id) ?? false} />
            {p.nome}
          </label>
        ))}
        <Acao icone="salvar" rotulo={registradas?.length ? "Atualizar presença" : "Salvar presença"} />
      </form>
    </Cartao>
  );
}
