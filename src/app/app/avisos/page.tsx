import { Suspense } from "react";
import Link from "next/link";
import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { agoraMs, haQuanto } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { MarcarLidas } from "./lidas";

export const metadata = { title: "Avisos" };

export default function AvisosPage() {
  return <Suspense fallback={<Carregando />}><Avisos /></Suspense>;
}

async function Avisos() {
  const u = await exigirLogin();
  const agora = agoraMs();
  const db = supabaseAdmin();
  const [{ data: mural }, { data: lembretes }] = await Promise.all([
    db.rpc("mural", { p_pessoa: u.pessoaId, p_limite: 40 }),
    db.from("notificacoes").select("id, titulo, corpo, url, agendada_para, lida_em").eq("pessoa_id", u.pessoaId).neq("tipo", "comunicado").lte("agendada_para", new Date(agora).toISOString())
      .order("agendada_para", { ascending: false }).limit(20),
  ]);
  type R = { id: string; titulo: string; texto: string; url: string | null; de: string; autor: string | null; publicado_em: string };
  const recados = (mural ?? []) as R[];
  return (
    <>
      <Cabecalho titulo="Avisos" arte="mural" voltar="/app" />
      <MarcarLidas />
      {!!lembretes?.length && (
        <div className="toques">
          {lembretes.map((n) => (
            // Link de lembrete antigo pode ser um redirecionamento: navegação completa
            <a key={n.id} href={n.url ?? "/app"} className="toque">
              <span className="ladrilho" style={n.lida_em ? { opacity: 0.4 } : undefined}><Icone nome="lembretes" cheio /></span>
              <div><strong>{n.titulo}</strong><small className="!whitespace-normal">{n.corpo}</small></div>
              <small className="self-start text-sm text-suave">{haQuanto(n.agendada_para, agora)}</small>
            </a>
          ))}
        </div>
      )}
      {recados.length > 0 && (
        <section className="bloco-app">
          <h2>Mural</h2>
          {recados.map((r) => (
            <article key={r.id} id={r.id} className="recado">
              <header><span>{[r.de, r.autor?.split(" ")[0]].filter(Boolean).join(", ")}</span><span>{haQuanto(r.publicado_em, agora)}</span></header>
              <h3>{r.titulo}</h3>
              <p>{r.texto}</p>
              {r.url && (r.url.startsWith("/") ? <Link href={r.url} aria-label="Abrir" className="acao acao-suave mt-2"><Icone nome="ir" /></Link> : <Acao href={r.url} externo icone="abrir" rotulo="Abrir link" tom="suave" className="mt-2" />)}
            </article>
          ))}
        </section>
      )}
      {!recados.length && !lembretes?.length && <Vazio>Nenhum aviso</Vazio>}
    </>
  );
}
