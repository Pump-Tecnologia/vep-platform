import { diaDe, diaEMes, semanaCheia } from "@/lib/app/datas";
import { notFound, redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { escopoNaCelula } from "@/lib/celulas/acesso";
import { CapaCelula, nomeEVersao } from "@/components/app/celula";
import { Avatar, Avatares } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { oracaoDoEncontro } from "@/lib/celulas/cuidado";
import { redeDaCelula } from "@/lib/celulas/minha";
import { brl } from "@/lib/format";
import { Cabecalho, agoraMs, quando } from "./ui";
import { FormRelatorio, RelatorioApp } from "./form-relatorio";

/** Relatório do encontro: preenche quem edita a célula, os demais só leem depois de enviado. */
export async function Relatorio({ encontro, ambiente }: { encontro: string; ambiente: "app" | "painel" }) {
  if (!/^[0-9a-f-]{36}$/.test(encontro)) notFound();
  const u = await exigirLogin();
  const base = ambiente === "painel" ? "/painel/celulas" : "/app/celula";

  const db = supabaseAdmin();
  const { data: e } = await db
    .from("encontros")
    .select("id, celula_id, inicio, status, total_presentes, total_visitantes, decisoes, oferta_centavos, observacoes, motivo_cancelamento, celulas(nome, versao, fuso, estrutura_id)")
    .eq("id", encontro)
    .maybeSingle();
  if (!e) notFound();
  const escopo = await escopoNaCelula(u, e.celula_id, ambiente);
  if (!escopo && ambiente === "app" && (await escopoNaCelula(u, e.celula_id, "painel"))) redirect(`/painel/celulas/relatorio/${e.id}`);
  if (!escopo) notFound();
  const celula = e.celulas as unknown as { nome: string; versao: number | null; fuso: string; estrutura_id: string | null };
  const quem = ambiente === "app" ? `${semanaCheia(diaDe(e.inicio, celula.fuso))}, ${diaEMes(diaDe(e.inicio, celula.fuso))}` : quando(e.inicio, celula.fuso);
  const topo = { titulo: celula.nome, sobre: quem };

  if (e.status === "realizado") {
    const { data: pres } = await db
      .from("presencas_encontro")
      .select("presente, visitante, pessoas(nome)")
      .eq("encontro_id", e.id);
    type Pr = { presente: boolean; visitante: boolean; pessoas: { nome: string } };
    const lista = (pres ?? []) as unknown as Pr[];
    if (ambiente === "app") {
      const vieram = lista.filter((p) => p.presente);
      const faltaram = lista.filter((p) => !p.presente);
      const oracao = await oracaoDoEncontro(u, e.id);
      const dados = [[e.total_visitantes, "Visitantes", "pessoaMais"], [e.decisoes, "Decisões", "coracao"], [e.oferta_centavos != null ? brl(e.oferta_centavos) : 0, "Oferta", "contribuir"]] as const;
      return (
        <>
          <Cabecalho titulo="Quem veio" voltar={`${base}/${e.celula_id}`} />
          <CapaCelula celula={celula} rede={await redeDaCelula(celula.estrutura_id)} sobre={quem}>
            <div className="lado-a-lado !items-end"><span className="capa-conta menor"><b>{e.total_presentes}</b><span className="ml-1.5">de {lista.length}</span></span><Avatares nomes={vieram.map((p) => p.pessoas.nome)} max={3} /></div>
          </CapaCelula>
          {dados.filter(([n]) => n).map(([n, nome, icone]) => <div key={nome} className="toque"><span className="ladrilho"><Icone nome={icone} cheio /></span><div><strong>{nome}</strong></div><b className="quanto">{n}</b></div>)}
          {oracao && <section className="bloco"><h2>Oração</h2><p className="whitespace-pre-line">{oracao}</p></section>}
          {e.observacoes && <section className="bloco"><h2>Observações</h2><p className="whitespace-pre-line">{e.observacoes}</p></section>}
          {faltaram.length > 0 && <section className="bloco-app"><h2>Faltou <span>{faltaram.length}</span></h2>{faltaram.map((p, i) => <div key={i} className="toque"><Avatar nome={p.pessoas.nome} /><div><strong>{p.pessoas.nome}</strong></div></div>)}</section>}
        </>
      );
    }
    return (
      <>
        <Cabecalho {...topo} voltar={`${base}/${e.celula_id}`} />
        <div className="rounded-xl superficie p-4 text-sm">
          <p>
            {e.total_presentes} presentes, {e.total_visitantes} visitantes, {e.decisoes} decisões
            {e.oferta_centavos != null && `, oferta ${brl(e.oferta_centavos)}`}
          </p>
          {e.observacoes && <p className="mt-2 text-suave">{e.observacoes}</p>}
          <ul className="mt-3 grid grid-cols-2 gap-1">
            {lista.map((p, i) => (
              <li key={i} className={p.presente ? "" : "text-suave line-through"}>
                {p.pessoas.nome} {p.visitante && <span className="text-cor">(visitante)</span>}
              </li>
            ))}
          </ul>
        </div>
      </>
    );
  }
  if (e.status === "cancelado") {
    return (
      <>
        <Cabecalho {...topo} voltar={`${base}/${e.celula_id}`} />
        <p className={ambiente === "app" ? "bloco" : "text-suave"}>Não teve encontro{e.motivo_cancelamento && `: ${e.motivo_cancelamento}`}</p>
      </>
    );
  }
  if (new Date(e.inicio).getTime() > agoraMs()) {
    return (
      <>
        <Cabecalho {...topo} voltar={`${base}/${e.celula_id}`} />
        <p className="text-suave">O relatório abre depois que o encontro começar.</p>
      </>
    );
  }

  if (escopo === "leitura") {
    return (
      <>
        <Cabecalho {...topo} voltar={`${base}/${e.celula_id}`} />
        <p className="text-suave">O relatório ainda não foi enviado.</p>
      </>
    );
  }

  const { data: part } = await db
    .from("celula_participantes")
    .select("funcao, pessoas(id, nome)")
    .eq("celula_id", e.celula_id)
    .is("ate", null);
  type Pa = { funcao: string; pessoas: { id: string; nome: string } };
  const pessoas = ((part ?? []) as unknown as Pa[])
    .map((p) => ({ id: p.pessoas.id, nome: p.pessoas.nome, frequentador: p.funcao === "frequentador" }))
    .sort((a, b) => a.nome.localeCompare(b.nome));

  if (ambiente === "app") {
    const rede = await redeDaCelula(celula.estrutura_id);
    const { nome, versao } = nomeEVersao(celula);
    return (
      <>
        <Cabecalho titulo="Quem veio" voltar={`${base}/${e.celula_id}`} />
        <RelatorioApp encontroId={e.id} pessoas={pessoas} cor={rede?.cor} imagem={rede?.capa_url} topo={<><div><h2>{nome}</h2><p>{quem}</p></div>{versao && <span className="versao">{versao}</span>}</>} />
      </>
    );
  }
  return (
    <>
      <Cabecalho {...topo} voltar={`${base}/${e.celula_id}`} />
      <FormRelatorio encontroId={e.id} pessoas={pessoas} />
    </>
  );
}
