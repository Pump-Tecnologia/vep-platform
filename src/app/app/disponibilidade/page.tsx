import { Carregando } from "@/components/ui";
import { Acao } from "@/components/acao";
import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { meusMinisterios } from "@/lib/ministerios/acesso";
import { adicionarIndisponibilidade, removerIndisponibilidade } from "@/modulos/ministerios/acoes";
import { Cabecalho, Cartao, campo, diaBR } from "@/modulos/ministerios/ui";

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
      <Cabecalho titulo="Dias que não posso" arte="disponibilidade" voltar="/app/escala" />

      <Cartao>
        <form action={adicionarIndisponibilidade} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm">
              De
              <input type="date" name="de" required min={hoje} className={campo} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Até
              <input type="date" name="ate" required min={hoje} className={campo} />
            </label>
          </div>
          {ministerios.length > 1 && (
            <select name="ministerioId" className={campo} defaultValue="">
              <option value="">Todos os ministérios</option>
              {ministerios.map((m) => (
                <option key={m.id} value={m.id}>
                  Só {m.nome}
                </option>
              ))}
            </select>
          )}
          <input name="motivo" placeholder="Motivo (opcional)" className={campo} maxLength={200} />
          <Acao icone="mais" rotulo="Adicionar" />
        </form>
      </Cartao>

      <ul className="flex flex-col gap-2">
        {(lista ?? []).map((i) => (
          <li key={i.id} className="flex items-center justify-between rounded-xl superficie px-5 py-4">
            <span>
              <span className="font-medium">{i.de === i.ate ? diaBR(i.de) : `${diaBR(i.de)} a ${diaBR(i.ate)}`}</span>
              <span className="block text-sm text-suave">
                {[i.motivo, (i.ministerios as unknown as { nome: string } | null)?.nome].filter(Boolean).join(" · ") || "Todos os ministérios"}
              </span>
            </span>
            <form action={removerIndisponibilidade}>
              <input type="hidden" name="id" value={i.id} />
              <Acao icone="remover" rotulo="Remover" tom="perigo" />
            </form>
          </li>
        ))}
        {!lista?.length && <p className="text-suave">Nenhum dia marcado.</p>}
      </ul>
    </>
  );
}
