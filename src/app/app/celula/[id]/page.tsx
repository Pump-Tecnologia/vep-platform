import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Acao } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { Atalhos, Dia } from "@/components/app/capa";
import { CapaCelula } from "@/components/app/celula";
import { Avatar, Avatares } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { agoraMs, diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import { eventosDoApp } from "@/lib/app/eventos";
import { exigirLogin } from "@/lib/auth";
import { escopoNaCelula, estruturasDe } from "@/lib/celulas/acesso";
import { celebracoes, faltosos } from "@/lib/celulas/cuidado";
import { redeDaCelula } from "@/lib/celulas/minha";
import { eventoPassou } from "@/lib/datas";
import { quemComprou } from "@/lib/evento-compras";
import { linkWhats } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { confirmarAnfitriao, removerPessoa } from "@/modulos/celulas/acoes";
import { CancelarEncontro } from "@/modulos/celulas/encontro";
import { FormAdicionarPessoa } from "@/modulos/celulas/formularios";
import { DIAS_SEMANA, FUNCAO } from "@/modulos/celulas/ui";

export const metadata = { title: "Célula" };

export default function Page({ params, searchParams }: PageProps<"/app/celula/[id]">) {
  return <Suspense fallback={<Carregando />}>{Promise.all([params, searchParams]).then(([p, s]) => <CelulaDoLider id={p.id} enviado={s.relatorio === "ok"} />)}</Suspense>;
}

/** A célula pra quem lidera: o relatório que falta, quem sumiu, quem faz aniversário e a lista de gente. */
async function CelulaDoLider({ id, enviado }: { id: string; enviado: boolean }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const u = await exigirLogin();
  // Aviso de supervisor aponta pro app: leva pro painel, onde ele cuida das células
  if (!(await escopoNaCelula(u, id, "app"))) {
    if (await escopoNaCelula(u, id, "painel")) redirect(`/painel/celulas/${id}`);
    notFound();
  }
  const db = supabaseAdmin();
  const agora = agoraMs();
  const [{ data: c }, { data: pessoas }, { data: encontros }, sumidos, festa, eventos, estruturas] = await Promise.all([
    db.from("celulas").select("nome, versao, estrutura_id, fuso, dia_semana, horario, bairro, cidade").eq("id", id).single(),
    db.from("celula_participantes").select("funcao, pessoas(id, nome, telefone)").eq("celula_id", id).is("ate", null),
    db.from("encontros").select("id, inicio, status, local, anfitriao_confirmado, total_presentes, total_visitantes, estudo_id, estudos(titulo), encontro_confirmacoes(vai, pessoas(nome))")
      .eq("celula_id", id).gte("inicio", new Date(agora - 56 * 864e5).toISOString()).order("inicio", { ascending: false }),
    faltosos([id]), celebracoes(id), eventosDoApp(u.pessoaId), estruturasDe(u.pessoaId),
  ]);
  if (!c) notFound();
  const evento = eventos.find((e) => e.tem_inscricao !== false && e.status === "publicado" && !eventoPassou(e, agora));
  const [rede, gente] = await Promise.all([redeDaCelula(c.estrutura_id), evento ? quemComprou(u, evento.id) : null]);
  const daqui = gente?.pessoas.filter((p) => p.celula_id === id) ?? [];

  const proximo = (encontros ?? []).findLast((e) => Date.parse(e.inicio) > agora && e.status === "previsto");
  const devendo = (encontros ?? []).filter((e) => Date.parse(e.inicio) <= agora && e.status === "previsto");
  const passados = (encontros ?? []).filter((e) => Date.parse(e.inicio) <= agora && e.status !== "previsto").slice(0, 4);
  const vao = ((proximo?.encontro_confirmacoes ?? []) as unknown as { vai: boolean; pessoas: { nome: string } }[]).filter((x) => x.vai).map((x) => x.pessoas.nome);
  type P = { funcao: string; pessoas: { id: string; nome: string; telefone: string | null } };
  const ordem = Object.keys(FUNCAO);
  const lista = ((pessoas ?? []) as unknown as P[]).sort((a, b) => ordem.indexOf(a.funcao) - ordem.indexOf(b.funcao) || a.pessoas.nome.localeCompare(b.pessoas.nome));
  const quando = (iso: string) => `${semanaCheia(diaDe(iso, c.fuso))}, ${horaDe(iso, c.fuso)}`;

  return (
    <>
      <Cabecalho titulo="Minha célula">
        {estruturas.length > 0 && <Acao href="/app/celula/rede" icone="redes" rotulo="Minha rede" tom="faixa" />}
      </Cabecalho>
      {enviado && !devendo.length && <p role="status" className="toque preta"><span className="ladrilho"><Icone nome="salvar" /></span><span className="toque-meio"><strong>Relatório enviado</strong></span></p>}
      <CapaCelula celula={c} rede={rede} sobre={proximo?.local ?? [c.bairro, c.cidade].filter(Boolean).join(", ")}>
        {vao.length > 0 && <Avatares nomes={vao} max={5} />}
        <strong className="capa-grande-letra">{proximo ? quando(proximo.inicio) : `${DIAS_SEMANA[c.dia_semana]}, ${c.horario.slice(0, 5)}`}</strong>
        {devendo.map((e) => <Link key={e.id} href={`/app/celula/relatorio/${e.id}`} className="pilula"><span>Quem veio {quando(e.inicio).split(",")[0].toLowerCase()}?</span><span><Icone nome="ir" /></span></Link>)}
      </CapaCelula>

      {proximo && (
        <div className="toque">
          <Dia data={proximo.inicio} fuso={c.fuso} />
          <div><strong>{proximo.anfitriao_confirmado ? "Casa confirmada" : "Confirmar a casa"}</strong><small>Próximo encontro</small></div>
          <div className="responder">
            <CancelarEncontro encontroId={proximo.id} />
            {!proximo.anfitriao_confirmado && <form action={confirmarAnfitriao}><input type="hidden" name="encontroId" value={proximo.id} /><button className="redondo" aria-label="Confirmar a casa"><Icone nome="salvar" /></button></form>}
          </div>
        </div>
      )}
      {proximo?.estudo_id && (
        <Link href={`/app/estudos/${proximo.estudo_id}`} className="toque">
          <span className="ladrilho"><Icone nome="escola" cheio /></span>
          <div><strong>{(proximo.estudos as unknown as { titulo: string } | null)?.titulo}</strong><small>Estudo da semana</small></div>
          <span className="redondo claro"><Icone nome="ir" /></span>
        </Link>
      )}
      {sumidos.slice(0, 5).map((f) => (
        <div key={f.pessoaId} className="toque">
          <Avatar nome={f.nome} />
          <div><strong>{f.nome} sumiu</strong><small>{f.faltas} semanas sem vir</small></div>
          {f.whatsapp && <a href={f.whatsapp} target="_blank" rel="noreferrer" aria-label={`Chamar ${f.nome} no WhatsApp`} className="redondo"><Icone nome="whatsapp" cheio /></a>}
        </div>
      ))}
      {festa.map((f) => (
        <div key={f.pessoa_id + f.tipo} className="toque">
          <Avatar nome={f.nome} />
          <div><strong>{f.nome}</strong><small>{f.tipo === "aniversario" ? "Aniversário" : f.detalhe[0].toUpperCase() + f.detalhe.slice(1)}, {semanaCheia(f.data).toLowerCase()}</small></div>
          {f.telefone ? <a href={linkWhats(f.telefone)} target="_blank" rel="noreferrer" aria-label={`Chamar ${f.nome} no WhatsApp`} className="redondo claro"><Icone nome="bolo" cheio /></a> : <span className="redondo claro"><Icone nome="bolo" cheio /></span>}
        </div>
      ))}
      {evento && daqui.length > 0 && (
        <Link href={`/app/eventos/${evento.id}/quem`} className="toque">
          <span className="ladrilho"><Icone nome="ingresso" cheio /></span>
          <div><strong>{daqui.filter((p) => p.situacao === "comprou").length} de {daqui.length}</strong><small>{evento.nome}</small></div>
          <span className="redondo claro"><Icone nome="ir" /></span>
        </Link>
      )}

      <Atalhos itens={[
        { href: "/app/celula/acompanhamentos", nome: "Pessoas pra ligar", icone: "telefone" },
        { href: "/app/celula/discipulado", nome: "Meus discípulos", icone: "lideres" },
      ]} />
      {passados.length > 0 && (
        <section className="bloco-app">
          <h2>Últimos encontros</h2>
          {passados.map((e) => (
            <Link key={e.id} href={`/app/celula/relatorio/${e.id}`} className="toque">
              <Dia data={e.inicio} fuso={c.fuso} />
              <div><strong>{e.status === "cancelado" ? "Não teve" : `${e.total_presentes} ${e.total_presentes === 1 ? "pessoa" : "pessoas"}`}</strong>{!!e.total_visitantes && <small>{e.total_visitantes} {e.total_visitantes === 1 ? "visitante" : "visitantes"}</small>}</div>
              <Icone nome="ir" />
            </Link>
          ))}
        </section>
      )}

      <section className="bloco-app">
        <h2>Pessoas <span>{lista.length}</span></h2>
        {lista.map((p) => (
          <div key={p.pessoas.id} className="toque">
            <Avatar nome={p.pessoas.nome} />
            <div><strong>{p.pessoas.nome}</strong><small>{FUNCAO[p.funcao]}</small></div>
            <div className="responder">
              {p.funcao !== "lider" && (
                <form action={removerPessoa}>
                  <input type="hidden" name="celulaId" value={id} /><input type="hidden" name="pessoaId" value={p.pessoas.id} />
                  <AcaoSegura icone="retirar" rotulo="Tirar" tom="suave" />
                </form>
              )}
              {p.pessoas.telefone && <a href={linkWhats(p.pessoas.telefone)} target="_blank" rel="noreferrer" aria-label={`Chamar ${p.pessoas.nome} no WhatsApp`} className="redondo claro"><Icone nome="whatsapp" cheio /></a>}
            </div>
          </div>
        ))}
        <div className="bloco"><FormAdicionarPessoa celulaId={id} /></div>
      </section>
    </>
  );
}
