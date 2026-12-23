import { Suspense } from "react";
import { Acao } from "@/components/acao";
import { Tela } from "@/components/app/tela";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Situacao, Vazio } from "@/components/ui";
import { minhasIgrejas } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { linkWhats } from "@/lib/format";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { QueroServir } from "./servir";

export const metadata = { title: "Servir" };

export default function MinisteriosPage() {
  return <Suspense fallback={<Carregando />}><Ministerios /></Suspense>;
}

async function Ministerios() {
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const [{ data }, { data: pedidos }] = await Promise.all([
    db.from("ministerios").select("id, nome, usa_repertorio, ministerio_membros(pessoa_id, funcao, status, pessoas(nome, telefone))").in("igreja_id", (await minhasIgrejas(u.pessoaId)).map((i) => i.id)).eq("ativo", true).order("nome"),
    db.from("solicitacoes").select("ministerio_id").eq("pessoa_id", u.pessoaId).eq("tipo", "servir").in("status", ["aberta", "em_andamento"]),
  ]);
  type M = { pessoa_id: string; funcao: string; status: string; pessoas: { nome: string; telefone: string | null } };
  const lista = (data ?? []).map((m) => {
    const membros = (m.ministerio_membros as unknown as M[]).filter((x) => x.status !== "saiu");
    return { ...m, eu: membros.find((x) => x.pessoa_id === u.pessoaId), lideres: membros.filter((x) => x.funcao === "lider" && x.status === "ativo") };
  });
  const meus = lista.filter((m) => m.eu);
  const outros = lista.filter((m) => !m.eu);
  const pedidos_ = new Set((pedidos ?? []).map((p) => p.ministerio_id));
  return (
    <Tela area="ministerios">
      <Cabecalho titulo="Servir" arte="ministerios" voltar="/app/mais">
        {meus.length > 0 && <Acao href="/app/escala" icone="escala" rotulo="Minha escala" tom="faixa" />}
      </Cabecalho>
      {meus.map((m) => (
        <section key={m.id} className="superficie flex flex-col gap-3 rounded-xl p-5">
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-xl">{m.nome}</h2><p className="text-suave">{{ lider: "Você lidera", auxiliar: "Você ajuda a liderar", membro: "Você serve aqui" }[m.eu!.funcao]}</p></div>
            {m.eu!.status === "em_teste" && <Situacao s="em_teste">Começando</Situacao>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Acao href="/app/disponibilidade" icone="disponibilidade" rotulo="Dias que não posso" tom="suave" />
            {m.usa_repertorio && <Acao href={`/app/musicas/${m.id}`} icone="musicas" rotulo="Músicas" tom="suave" />}
            {m.eu!.funcao !== "membro" && <Acao href={`/app/equipe/lideres/ministerio/${m.id}`} icone="membros" rotulo="Equipe" tom="suave" />}
            {m.lideres.filter((l) => l.pessoa_id !== u.pessoaId && l.pessoas.telefone).map((l) => (
              <Acao key={l.pessoa_id} href={linkWhats(l.pessoas.telefone!)} externo icone="whatsapp" rotulo={`Falar com ${l.pessoas.nome}`} tom="suave">{l.pessoas.nome.split(" ")[0]}</Acao>
            ))}
          </div>
        </section>
      ))}
      {outros.length > 0 && (
        <section className="bloco-app">
          <h2>{meus.length ? "Outros ministérios" : "Ministérios"}</h2>
          <div className="toques">
            {outros.map((m) => (
              <div key={m.id} className="toque">
                <span className="ladrilho"><Icone nome="ministerios" cheio /></span>
                <div><strong>{m.nome}</strong>{m.lideres.length > 0 && <small>{m.lideres.map((l) => l.pessoas.nome).join(", ")}</small>}</div>
                <QueroServir ministerio={m.id} nome={m.nome} pedido={pedidos_.has(m.id)} />
              </div>
            ))}
          </div>
        </section>
      )}
      {!lista.length && <Vazio>Nenhum ministério ainda</Vazio>}
    </Tela>
  );
}
