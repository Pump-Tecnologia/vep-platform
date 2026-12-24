import { Suspense } from "react";
import Link from "next/link";
import { Atalhos, type AtalhoApp } from "@/components/app/capa";
import { Tela } from "@/components/app/tela";
import { Avatares } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { agendaDaPessoa } from "@/lib/app/agenda";
import { diaDe, diaEMes, semanaCheia } from "@/lib/app/datas";
import { minhasIgrejas } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { linkWhats } from "@/lib/format";
import { iconeServir } from "@/lib/ministerios/icone";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { QueroServir } from "./servir";

export const metadata = { title: "Ministérios" };

export default function MinisteriosPage() {
  return <Suspense fallback={<Carregando />}><Ministerios /></Suspense>;
}

async function Ministerios() {
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const [{ data }, { data: pedidos }, agenda] = await Promise.all([
    db.from("ministerios").select("id, nome, usa_repertorio, ministerio_membros(pessoa_id, funcao, status, pessoas(nome, telefone))").in("igreja_id", (await minhasIgrejas(u.pessoaId)).map((i) => i.id)).eq("ativo", true).order("nome"),
    db.from("solicitacoes").select("ministerio_id").eq("pessoa_id", u.pessoaId).eq("tipo", "servir").in("status", ["aberta", "em_andamento"]),
    agendaDaPessoa(u.pessoaId),
  ]);
  type M = { pessoa_id: string; funcao: string; status: string; pessoas: { nome: string; telefone: string | null } };
  const lista = (data ?? []).map((m) => {
    const membros = (m.ministerio_membros as unknown as M[]).filter((x) => x.status !== "saiu");
    return { ...m, membros, eu: membros.find((x) => x.pessoa_id === u.pessoaId), lideres: membros.filter((x) => x.funcao === "lider" && x.status === "ativo") };
  });
  const meus = lista.filter((m) => m.eu);
  const outros = lista.filter((m) => !m.eu);
  const jaPediu = new Set((pedidos ?? []).map((p) => p.ministerio_id));
  const lidero = meus.filter((m) => m.eu!.funcao !== "membro");
  const nomear = (base: string, m: { nome: string }, varios: boolean) => (varios ? `${base} ${m.nome}` : base);
  const comMusica = meus.filter((m) => m.usa_repertorio);
  const contatos = new Map(meus.flatMap((m) => m.lideres).filter((l) => l.pessoa_id !== u.pessoaId && l.pessoas.telefone).map((l) => [l.pessoa_id, l.pessoas]));
  const atalhos: AtalhoApp[] = meus.length === 0 ? [] : [
    { href: "/app/escala", nome: "Minha escala", icone: "escala" },
    { href: "/app/disponibilidade", nome: "Dias que não posso", icone: "disponibilidade" },
    ...comMusica.map((m) => ({ href: `/app/musicas/${m.id}`, nome: nomear("Músicas", m, comMusica.length > 1), icone: "musicas" as const })),
    ...lidero.map((m) => ({ href: `/app/equipe/lideres/ministerio/${m.id}`, nome: nomear("Equipe", m, lidero.length > 1), icone: "membros" as const })),
    ...[...contatos.values()].map((p) => ({ href: linkWhats(p.telefone!), nome: p.nome.split(" ")[0], icone: "whatsapp" as const, externo: true })),
  ];
  return (
    <Tela area="ministerios">
      <Cabecalho titulo="Ministérios" voltar="/app/mais" />
      {meus.map((m) => {
        const proxima = agenda.find((i) => i.escala && i.ministerioId === m.id);
        const dia = proxima && diaDe(proxima.inicio);
        return (
          <Link key={m.id} href={proxima?.href ?? "/app/escala"} className="preto min-h-[210px]">
            <div className="flex items-start justify-between">
              <Icone nome={iconeServir(m.nome)} cheio className="h-11 w-11" />
              <Avatares nomes={m.membros.filter((x) => x.pessoa_id !== u.pessoaId && x.status === "ativo").map((x) => x.pessoas.nome)} max={3} />
            </div>
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="capa-grande-letra">{m.nome}</h2>
                {dia ? <p className="mt-2">{proxima.escala!.funcao}, {semanaCheia(dia).toLowerCase()}, {diaEMes(dia)}</p> : m.eu!.status === "em_teste" && <p className="mt-2">Começando</p>}
              </div>
              <span className="redondo claro"><Icone nome="ir" /></span>
            </div>
          </Link>
        );
      })}
      <Atalhos itens={atalhos} />
      {outros.length > 0 && (
        <section className="bloco-app">
          {meus.length > 0 && <h2>Outros</h2>}
          <div className="fichas">
            {outros.map((m) => (
              <div key={m.id} className="ficha">
                <div><Icone nome={iconeServir(m.nome)} cheio /><QueroServir ministerio={m.id} nome={m.nome} pedido={jaPediu.has(m.id)} /></div>
                <div><strong>{m.nome}</strong>{m.membros.length > 0 && <small>{m.membros.length === 1 ? "1 pessoa" : `${m.membros.length} pessoas`}</small>}</div>
              </div>
            ))}
          </div>
        </section>
      )}
      {!lista.length && <Vazio>Nenhum ministério ainda</Vazio>}
    </Tela>
  );
}
