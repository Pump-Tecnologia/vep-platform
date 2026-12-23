import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { meusMinisterios } from "@/lib/ministerios/acesso";
import { adicionarIndisponibilidade, removerIndisponibilidade } from "@/modulos/ministerios/acoes";
import { Cabecalho, Cartao, botao, campo, diaBR } from "@/modulos/ministerios/ui";

export const metadata = { title: "Disponibilidade" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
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
      <Cabecalho titulo="Dias que não posso" voltar="/app/escala" />
      <p className="text-sm text-slate-600">
        Marca aqui viagem, plantão, prova etc. A escala automática não te coloca nesses dias.
      </p>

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
          <button className={botao}>Adicionar</button>
        </form>
      </Cartao>

      <ul className="flex flex-col gap-2">
        {(lista ?? []).map((i) => (
          <li key={i.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3">
            <span>
              <span className="font-medium">{i.de === i.ate ? diaBR(i.de) : `${diaBR(i.de)} a ${diaBR(i.ate)}`}</span>
              <span className="block text-sm text-slate-500">
                {[i.motivo, (i.ministerios as unknown as { nome: string } | null)?.nome].filter(Boolean).join(" · ") || "Todos os ministérios"}
              </span>
            </span>
            <form action={removerIndisponibilidade}>
              <input type="hidden" name="id" value={i.id} />
              <button className="text-sm text-red-600">remover</button>
            </form>
          </li>
        ))}
        {!lista?.length && <p className="text-slate-500">Nenhum dia marcado.</p>}
      </ul>
    </>
  );
}
