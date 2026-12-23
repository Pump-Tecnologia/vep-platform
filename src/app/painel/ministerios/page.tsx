import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Tabela, Vazio } from "@/components/ui";
import { ministeriosDoPainel } from "@/lib/ministerios/acesso";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { daquiADias } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Ministérios" };

export default function MinisteriosPage() {
  return <Suspense fallback={<Carregando />}><Lista /></Suspense>;
}

async function Lista() {
  const { u } = await exigirArea("ministerios");
  const lista = await ministeriosDoPainel(u, await igrejasFiltradas(u, ["ministerios.ver", "ministerios.editar"]));
  const ids = lista.map((m) => m.id);
  const db = supabaseAdmin();
  const [{ data: membros }, { data: rascunhos }] = await Promise.all([
    db.from("ministerio_membros").select("ministerio_id, funcao, pessoas(nome)").in("ministerio_id", ids).eq("status", "ativo"),
    db.from("compromissos").select("ministerio_id").in("ministerio_id", ids).eq("escala_status", "rascunho").eq("cancelado", false).neq("tipo", "ensaio")
      .gte("inicio", daquiADias(0)).lte("inicio", daquiADias(14)),
  ]);
  return (
    <>
      <Cabecalho titulo="Ministérios" />
      {lista.length ? (
        <Tabela colunas={["Ministério", "Igreja", "Líderes", "Membros ativos", "Escalas a publicar (14 dias)"]}>
          {lista.map((m) => {
            const meus = (membros ?? []).filter((x) => x.ministerio_id === m.id);
            const n = (rascunhos ?? []).filter((r) => r.ministerio_id === m.id).length;
            return (
              <tr key={m.id}>
                <td>
                  <Link href={`/painel/ministerios/${m.id}`} className="flex items-center gap-2 font-medium underline-offset-2 hover:underline">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.cor ?? "#334155" }} />{m.nome}
                  </Link>
                </td>
                <td>{m.igreja}</td>
                <td>{meus.filter((x) => x.funcao === "lider").map((x) => (x.pessoas as unknown as { nome: string }).nome).join(", ") || "Sem líder"}</td>
                <td>{meus.length}</td>
                <td className={n ? "font-medium text-amber-700" : ""}>{n}</td>
              </tr>
            );
          })}
        </Tabela>
      ) : <Vazio>Nenhum ministério por aqui.</Vazio>}
    </>
  );
}
