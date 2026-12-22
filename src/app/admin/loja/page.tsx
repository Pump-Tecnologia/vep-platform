import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirEquipePagina } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Loja" };

export default function LojaAdminPage() {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Igrejas />
    </Suspense>
  );
}

async function Igrejas() {
  const u = await exigirEquipePagina();
  const ids = [...new Set(u.papeis.filter((p) => p.papel === "admin" || p.papel === "vendedor").map((p) => p.igreja_id))];
  if (ids.length === 1) redirect(`/admin/loja/${ids[0]}`);
  const { data: igrejas } = ids.length
    ? await supabaseAdmin().from("igrejas").select("id, nome").in("id", ids).order("nome")
    : { data: [] };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Loja</h1>
      <ul className="flex flex-col gap-2">
        {(igrejas ?? []).map((i) => (
          <li key={i.id}>
            <Link href={`/admin/loja/${i.id}`} className="block rounded-xl border border-slate-200 bg-white p-4 font-semibold">
              {i.nome}
            </Link>
          </li>
        ))}
      </ul>
      {!igrejas?.length && <p className="text-slate-500">Você não é vendedor em nenhuma igreja.</p>}
    </div>
  );
}
