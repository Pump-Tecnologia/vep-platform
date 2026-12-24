import { Dia } from "@/components/app/capa";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { diaEMes, semanaCheia } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { meusMinisterios } from "@/lib/ministerios/acesso";
import { adicionarIndisponibilidade, removerIndisponibilidade } from "@/modulos/ministerios/acoes";

export const metadata = { title: "Disponibilidade" };

export default function Page() {
  return (
    <Suspense fallback={<Carregando />}>
      <Disponibilidade />
    </Suspense>
  );
}

async function Disponibilidade() {
  const u = await exigirLogin();
  const ministerios = await meusMinisterios(u.pessoaId);
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const { data: lista } = await supabaseAdmin()
    .from("indisponibilidades")
    .select("id, de, ate, motivo, ministerios(nome)")
    .eq("pessoa_id", u.pessoaId)
    .gte("ate", hoje)
    .order("de");

  return (
    <>
      <Cabecalho titulo="Dias que não posso" voltar="/app/ministerios" />

      <form action={adicionarIndisponibilidade} className="bloco flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <label className="rotulado"><span className="px-1">De</span><input type="date" name="de" required min={hoje} className="campo" /></label>
          <label className="rotulado"><span className="px-1">Até</span><input type="date" name="ate" required min={hoje} className="campo" /></label>
        </div>
        {ministerios.length > 1 && (
          <select name="ministerioId" className="campo w-full" defaultValue="" aria-label="Ministério">
            <option value="">Todos os ministérios</option>
            {ministerios.map((m) => <option key={m.id} value={m.id}>Só {m.nome}</option>)}
          </select>
        )}
        <label className="rotulado"><span className="px-1">Motivo</span><input name="motivo" className="campo" maxLength={200} /></label>
        <button className="pilula preta"><span>Adicionar</span><span><Icone nome="mais" /></span></button>
      </form>
      {(lista ?? []).map((i) => {
        const dias = i.de === i.ate ? semanaCheia(i.de) : `Até ${diaEMes(i.ate)}`;
        const sobre = [i.motivo, (i.ministerios as unknown as { nome: string } | null)?.nome].filter(Boolean).join(", ");
        return (
          <div key={i.id} className="toque">
            <Dia data={`${i.de}T12:00:00-03:00`} />
            <div><strong>{dias}</strong>{sobre && <small>{sobre}</small>}</div>
            <form action={removerIndisponibilidade}>
              <input type="hidden" name="id" value={i.id} />
              <button className="redondo claro" aria-label="Remover"><Icone nome="fechar" /></button>
            </form>
          </div>
        );
      })}
    </>
  );
}
