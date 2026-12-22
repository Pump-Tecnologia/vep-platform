import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirPessoa, meusMinisterios } from "@/lib/ministerios/acesso";
import { Cartao, Selo, agoraIso, quando, rotulo } from "./ui";

export const metadata = { title: "Ministérios" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Inicio />
    </Suspense>
  );
}

async function Inicio() {
  const u = await exigirPessoa();
  const admin = u.papeis.filter((p) => p.papel === "admin").map((p) => p.igreja_id);
  const ministerios = await meusMinisterios(u.pessoaId, admin);
  const { data: escalas } = await supabaseAdmin()
    .from("escalas")
    .select("id, status, ministerio_funcoes(nome), compromissos!inner(id, titulo, inicio, escala_status, cancelado)")
    .eq("pessoa_id", u.pessoaId)
    .eq("compromissos.escala_status", "publicada")
    .eq("compromissos.cancelado", false)
    .gte("compromissos.inicio", agoraIso())
    .neq("status", "recusado")
    .limit(20);
  const proximas = (escalas ?? [])
    .map((e) => ({ ...e, c: e.compromissos as unknown as { id: string; titulo: string; inicio: string } }))
    .sort((a, b) => a.c.inicio.localeCompare(b.c.inicio))
    .slice(0, 3);
  const pendentes = (escalas ?? []).filter((e) => e.status === "pendente").length;

  return (
    <>
      <h1 className="text-2xl font-semibold">Olá, {u.nome.split(" ")[0]}</h1>

      {pendentes > 0 && (
        <Link href="/ministerios/minha-escala" className="rounded-xl border border-amber-200 bg-amber-50 p-4 font-medium text-amber-900">
          Você tem {pendentes} escala{pendentes > 1 ? "s" : ""} pra confirmar →
        </Link>
      )}

      <Cartao>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Próximas escalas</h2>
          <Link href="/ministerios/minha-escala" className="text-sm text-slate-500">
            ver todas
          </Link>
        </div>
        {proximas.length ? (
          <ul className="flex flex-col gap-2">
            {proximas.map((e) => (
              <li key={e.id}>
                <Link href={`/ministerios/compromissos/${e.c.id}`} className="flex items-center justify-between gap-2">
                  <span>
                    <span className="block font-medium">{e.c.titulo}</span>
                    <span className="text-sm text-slate-500">
                      {quando(e.c.inicio)} · {(e.ministerio_funcoes as unknown as { nome: string })?.nome}
                    </span>
                  </span>
                  <Selo s={e.status} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Nenhuma escala por enquanto.</p>
        )}
      </Cartao>

      <h2 className="font-semibold">Meus ministérios</h2>
      <ul className="flex flex-col gap-2">
        {ministerios.map((m) => (
          <li key={m.id}>
            <Link href={`/ministerios/${m.id}`} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
              <span className="flex items-center gap-2 font-semibold">
                <span className="h-3 w-3 rounded-full" style={{ background: m.cor ?? "#334155" }} />
                {m.nome}
              </span>
              <span className="text-sm text-slate-500">{m.lider ? "Liderança" : rotulo(m.status)}</span>
            </Link>
          </li>
        ))}
        {!ministerios.length && <p className="text-slate-500">Você ainda não está em nenhum ministério.</p>}
      </ul>
    </>
  );
}
