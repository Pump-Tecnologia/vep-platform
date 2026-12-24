import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Acao } from "@/components/acao";
import { CapaCelula, NoMapa } from "@/components/app/celula";
import { Avatar, Avatares } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { celulasLideradas, estruturasDe } from "@/lib/celulas/acesso";
import { celebracoes } from "@/lib/celulas/cuidado";
import { minhaCelula } from "@/lib/celulas/minha";
import { linkWhats } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { EuVou } from "@/modulos/celulas/encontro";
import { DIAS_SEMANA } from "@/modulos/celulas/ui";

export const metadata = { title: "Minha célula" };

export default function MinhaCelulaPage() {
  return <Suspense fallback={<Carregando />}><MinhaCelula /></Suspense>;
}

/** O integrante vê só a célula e a rede dele. Quem lidera cai direto na célula que lidera; quem cuida de rede, na rede. */
async function MinhaCelula() {
  const u = await exigirLogin();
  const [lidera, minha, estruturas] = await Promise.all([celulasLideradas(u.pessoaId), minhaCelula(u.pessoaId), estruturasDe(u.pessoaId)]);
  if (lidera.length === 1) redirect(`/app/celula/${lidera[0]}`);
  if (estruturas.length && !minha) redirect("/app/celula/rede");
  if (lidera.length > 1) return <Varias ids={lidera} />;
  if (!minha)
    return (
      <>
        <Cabecalho titulo="Minha célula" />
        <section className="preto min-h-52"><h2>Encontre uma célula perto de você</h2><Link href="/encontrar-celula" className="pilula !flex-none"><span>Procurar</span><span><Icone nome="buscar" /></span></Link></section>
      </>
    );
  const { celula: c, rede } = minha;
  const db = supabaseAdmin();
  const [{ data: proximo }, { data: lideres }, festa] = await Promise.all([
    db.from("encontros").select("id, inicio, local, estudo_id, estudos(titulo), encontro_confirmacoes(pessoa_id, vai, pessoas(nome))").eq("celula_id", c.id).eq("status", "previsto").gt("inicio", new Date().toISOString()).order("inicio").limit(1).maybeSingle(),
    db.from("celula_participantes").select("pessoas(nome, telefone)").eq("celula_id", c.id).is("ate", null).eq("funcao", "lider"),
    celebracoes(c.id),
  ]);
  const vao = ((proximo?.encontro_confirmacoes ?? []) as unknown as { pessoa_id: string; vai: boolean; pessoas: { nome: string } }[]).filter((x) => x.vai);
  const onde = proximo?.local ?? [c.bairro, c.cidade].filter(Boolean).join(", ");
  return (
    <>
      <Cabecalho titulo="Minha célula">{estruturas.length > 0 && <Acao href="/app/celula/rede" icone="redes" rotulo="Minha rede" tom="faixa" />}</Cabecalho>
      <CapaCelula celula={c} rede={rede} sobre={onde}>
        {vao.length > 0 && <Avatares nomes={vao.map((v) => v.pessoas.nome)} max={5} />}
        <strong className="capa-grande-letra">{proximo ? `${semanaCheia(diaDe(proximo.inicio, c.fuso))}, ${horaDe(proximo.inicio, c.fuso)}` : `${DIAS_SEMANA[c.dia_semana]}, ${c.horario.slice(0, 5)}`}</strong>
        <div className="lado-a-lado">
          {proximo && <EuVou encontroId={proximo.id} vai={vao.some((v) => v.pessoa_id === u.pessoaId)} />}
          {onde && <NoMapa onde={onde} />}
        </div>
      </CapaCelula>
      {proximo?.estudo_id && (
        <Link href={`/app/estudos/${proximo.estudo_id}`} className="toque">
          <span className="ladrilho"><Icone nome="estudos" cheio /></span>
          <div><strong>{(proximo.estudos as unknown as { titulo: string } | null)?.titulo}</strong><small>Estudo da semana</small></div>
          <span className="redondo claro"><Icone nome="ir" /></span>
        </Link>
      )}
      {festa.filter((f) => f.tipo === "aniversario").map((f) => (
        <div key={f.pessoa_id} className="toque"><Avatar nome={f.nome} /><div><strong>{f.nome}</strong><small>Aniversário, {semanaCheia(f.data).toLowerCase()}</small></div><span className="redondo claro"><Icone nome="bolo" cheio /></span></div>
      ))}
      {((lideres ?? []) as unknown as { pessoas: { nome: string; telefone: string | null } }[]).map(({ pessoas: x }) => (
        <div key={x.nome} className="toque">
          <Avatar nome={x.nome} />
          <div><strong>{x.nome}</strong><small>Líder</small></div>
          {x.telefone && <a href={linkWhats(x.telefone)} target="_blank" rel="noreferrer" aria-label={`Chamar ${x.nome} no WhatsApp`} className="redondo"><Icone nome="whatsapp" cheio /></a>}
        </div>
      ))}
      <Link href="/app/cuidado" className="toque"><span className="ladrilho"><Icone nome="oracao" cheio /></span><div><strong>Pedir oração</strong></div><span className="redondo claro"><Icone nome="mais" /></span></Link>
    </>
  );
}

async function Varias({ ids }: { ids: string[] }) {
  const { data } = await supabaseAdmin().from("celulas").select("id, nome, dia_semana, horario").in("id", ids).order("nome");
  return (
    <>
      <Cabecalho titulo="Minhas células" />
      {(data ?? []).map((c) => (
        <Link key={c.id} href={`/app/celula/${c.id}`} className="toque">
          <span className="ladrilho"><Icone nome="celulas" cheio /></span>
          <div><strong>{c.nome}</strong><small>{DIAS_SEMANA[c.dia_semana]}, {c.horario.slice(0, 5)}</small></div><Icone nome="ir" />
        </Link>
      ))}
    </>
  );
}
