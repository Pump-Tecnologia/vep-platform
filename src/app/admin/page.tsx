import { Suspense } from "react";
import Link from "next/link";
import { exigirEquipePagina, igrejasDaEquipe, temPapel } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { dataBR } from "@/lib/format";

export const metadata = { title: "Eventos" };

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Eventos />
    </Suspense>
  );
}

async function Eventos() {
  const u = await exigirEquipePagina();
  const { data: eventos } = await supabaseAdmin()
    .from("eventos")
    .select("id, nome, inicio, status, igrejas(nome)")
    .in("igreja_id", igrejasDaEquipe(u))
    .order("inicio", { ascending: false });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Olá, {u.nome.split(" ")[0]}</h1>
        {igrejasDaEquipe(u).some((id) => temPapel(u, id, ["secretaria"])) && (
          <Link href="/admin/eventos/novo" className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">
            + Novo evento
          </Link>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {(eventos ?? []).map((e) => (
          <li key={e.id}>
            <Link href={`/admin/eventos/${e.id}`} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
              <span>
                <span className="block font-semibold">{e.nome}</span>
                <span className="text-sm text-slate-500">
                  {dataBR(e.inicio)} · {(e.igrejas as unknown as { nome: string })?.nome}
                </span>
              </span>
              <span className="text-sm text-slate-500">{e.status}</span>
            </Link>
          </li>
        ))}
        {!eventos?.length && <p className="text-slate-500">Nenhum evento ainda. Crie o primeiro em “Novo evento”.</p>}
      </ul>
    </div>
  );
}
