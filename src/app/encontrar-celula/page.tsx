import { Carregando, Espaco, Faixa } from "@/components/ui";
import { Acao } from "@/components/acao";
import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Participar } from "./participar";

export const metadata = { title: "Encontre uma célula" };

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const campo = "campo";

export default function EncontrarPage({ searchParams }: PageProps<"/encontrar-celula">) {
  return (
    <Espaco area="celulas" estreito>
      <Faixa titulo="Encontre uma célula" arte="celulas" />
      <Suspense fallback={<Carregando />}>
        <Busca searchParams={searchParams} />
      </Suspense>
    </Espaco>
  );
}

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Busca({ searchParams }: Pick<PageProps<"/encontrar-celula">, "searchParams">) {
  const sp = await searchParams;
  const igreja = um(sp.igreja);
  const rede = um(sp.rede);
  const sexo = um(sp.sexo);
  const idade = Number(um(sp.idade)) || null;
  const local = um(sp.local).trim();
  const db = supabaseAdmin();

  const { data: igrejas } = await db.from("igrejas").select("id, nome, slug").eq("ativa", true).order("nome");
  const atual = igrejas?.find((i) => i.slug === igreja) ?? (igrejas?.length === 1 ? igrejas[0] : undefined);
  const { data: redes } = atual
    ? await db.from("estruturas").select("id, nome").eq("igreja_id", atual.id).is("pai_id", null).eq("ativa", true).order("nome")
    : { data: [] };

  let celulas: { id: string; nome: string; dia_semana: number; horario: string; bairro: string | null; cidade: string | null; sexo: string | null; idade_min: number | null; idade_max: number | null; publico: string | null; estrutura_id: string | null }[] = [];
  if (atual) {
    let q = db
      .from("celulas")
      .select("id, nome, dia_semana, horario, bairro, cidade, sexo, idade_min, idade_max, publico, estrutura_id")
      .eq("igreja_id", atual.id)
      .eq("status", "ativa")
      .order("bairro")
      .limit(200);
    if (sexo === "M" || sexo === "F") q = q.or(`sexo.is.null,sexo.eq.${sexo}`);
    if (idade) q = q.or(`idade_min.is.null,idade_min.lte.${idade}`).or(`idade_max.is.null,idade_max.gte.${idade}`);
    if (local) q = q.or(`bairro.ilike.%${local.replace(/[%,().]/g, "")}%,cidade.ilike.%${local.replace(/[%,().]/g, "")}%`);
    if (rede && /^[0-9a-f-]{36}$/.test(rede)) {
      // a rede e tudo abaixo dela
      const ids = new Set([rede]);
      let fronteira = [rede];
      while (fronteira.length) {
        const { data: f } = await db.from("estruturas").select("id").in("pai_id", fronteira);
        fronteira = (f ?? []).map((x) => x.id).filter((id) => !ids.has(id));
        fronteira.forEach((id) => ids.add(id));
      }
      q = q.in("estrutura_id", [...ids]);
    }
    celulas = (await q).data ?? [];
  }

  return (
    <>
      <form className="grid grid-cols-2 gap-2">
        {(igrejas?.length ?? 0) > 1 && (
          <select name="igreja" defaultValue={atual?.slug ?? ""} className={`${campo} col-span-2`}>
            <option value="">Escolha a igreja</option>
            {igrejas!.map((i) => <option key={i.id} value={i.slug}>{i.nome}</option>)}
          </select>
        )}
        <select name="rede" defaultValue={rede} className={campo}>
          <option value="">Todas as redes</option>
          {(redes ?? []).map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
        </select>
        <select name="sexo" defaultValue={sexo} className={campo}>
          <option value="">Qualquer</option>
          <option value="M">Homem</option>
          <option value="F">Mulher</option>
        </select>
        <input name="idade" type="number" min={0} max={120} defaultValue={idade ?? ""} placeholder="Sua idade" className={campo} />
        <input name="local" defaultValue={local} placeholder="Bairro ou cidade" className={campo} />
        <Acao icone="buscar" rotulo="Buscar" />
      </form>

      {atual && celulas.length === 0 && <p className="text-suave">Nenhuma célula com esses filtros.</p>}
      <ul className="flex flex-col gap-2">
        {celulas.map((c) => {
          const onde = [c.bairro, c.cidade].filter(Boolean).join(", ");
          return (
            <li key={c.id} className="flex flex-col gap-2 rounded-xl superficie p-4">
              <div className="flex items-center justify-between">
                <span className="font-medium">{c.nome}</span>
                <span className="text-xs text-suave">
                  {c.sexo === "M" ? "Masculina" : c.sexo === "F" ? "Feminina" : "Mista"}
                  {(c.idade_min != null || c.idade_max != null) && ` · ${c.idade_min ?? 0}${c.idade_max != null ? `–${c.idade_max}` : "+"} anos`}
                </span>
              </div>
              <p className="text-sm text-suave">
                {DIAS[c.dia_semana]}, {c.horario.slice(0, 5)}
                {onde && (
                  <>
                    {" · "}
                    <a className="font-medium text-cor" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/${encodeURIComponent(onde)}`}>
                      {onde}
                    </a>
                  </>
                )}
              </p>
              <Participar celulaId={c.id} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
