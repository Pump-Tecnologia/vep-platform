import { Suspense } from "react";
import { Carregando, Cartao } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth";
import { igrejasDoPainel, igrejasFiltradas } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormLembrete } from "../forms";

export const metadata = { title: "Lembretes" };

export default function LembretesPage() {
  return <Suspense fallback={<Carregando />}><Lembretes /></Suspense>;
}

type Regra = { codigo: string; titulo: string; corpo: string; ativa: boolean; offset_min: number; igreja_id: string | null };

function momento(min: number) {
  if (!min) return "Na hora";
  const h = Math.abs(min) / 60;
  const t = h >= 24 && h % 24 === 0 ? `${h / 24} dia(s)` : `${h} hora(s)`;
  return min < 0 ? `${t} antes` : `${t} depois`;
}

async function Lembretes() {
  const u = await exigirPermissao("config.lembretes");
  const ids = await igrejasFiltradas(u, "config.lembretes");
  const { lista } = await igrejasDoPainel(u);
  const igreja = lista.find((i) => ids.includes(i.id));
  if (!igreja) return <p className="text-slate-600">Escolha no topo uma igreja em que você cuida dos lembretes.</p>;
  const { data } = await supabaseAdmin().from("regras_lembrete").select("codigo, titulo, corpo, ativa, offset_min, igreja_id").or(`igreja_id.is.null,igreja_id.eq.${igreja.id}`).order("codigo");
  const regras = new Map<string, Regra>();
  for (const r of (data ?? []) as Regra[]) if (r.igreja_id || !regras.has(r.codigo)) regras.set(r.codigo, r);
  return (
    <>
      <p className="text-sm text-slate-600">Avisos que o app manda sozinho em {igreja.nome}. O que está entre chaves, como {"{celula}"}, o sistema preenche.</p>
      <div className="grid gap-3 lg:grid-cols-2">
        {[...regras.values()].map((r) => (
          <Cartao key={`${igreja.id}:${r.codigo}`}>
            <p className="mb-2 text-xs text-slate-500">{momento(r.offset_min)}</p>
            <FormLembrete igreja={igreja.id} regra={r} />
          </Cartao>
        ))}
      </div>
    </>
  );
}
