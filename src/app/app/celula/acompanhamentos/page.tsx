import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { registrarContato } from "@/modulos/celulas/acoes";
import { Cabecalho, agoraMs } from "@/modulos/celulas/ui";

export const metadata = { title: "Acompanhamentos" };

export default function AcompanhamentosPage() {
  return (
    <>
      <Cabecalho titulo="Pra acompanhar" voltar="/app/celula" />
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Lista />
      </Suspense>
    </>
  );
}

async function Lista() {
  const pessoaId = (await exigirLogin()).pessoaId;
  const { data } = await supabaseAdmin()
    .from("acompanhamentos")
    .select("id, motivo, status, prazo, ultimo_contato, pessoas!acompanhamentos_pessoa_id_fkey(nome, telefone), celulas(nome)")
    .eq("responsavel_id", pessoaId)
    .in("status", ["aberto", "em_andamento"])
    .order("prazo");
  type A = { id: string; motivo: string; status: string; prazo: string; ultimo_contato: string | null; pessoas: { nome: string; telefone: string | null }; celulas: { nome: string } | null };
  const lista = (data ?? []) as unknown as A[];
  if (!lista.length) return <p className="text-slate-600">Tudo em dia por aqui. 👏</p>;

  return (
    <ul className="flex flex-col gap-2">
      {lista.map((a) => {
        const atrasado = !a.ultimo_contato && new Date(a.prazo).getTime() < agoraMs();
        return (
          <li key={a.id} className={`rounded-xl border bg-white p-3 text-sm ${atrasado ? "border-red-200" : "border-slate-200"}`}>
            <div className="flex items-center justify-between">
              <span className="font-medium">{a.pessoas.nome}</span>
              <span className="text-slate-500">{a.motivo === "visitante" ? "Visitante" : a.motivo} · {a.celulas?.nome}</span>
            </div>
            <p className={atrasado ? "text-red-700" : "text-slate-500"}>
              {a.ultimo_contato ? `Último contato ${new Date(a.ultimo_contato).toLocaleDateString("pt-BR")}` : atrasado ? "Contato atrasado" : "Ligar até " + new Date(a.prazo).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {a.pessoas.telefone && (
                <a href={`https://wa.me/55${a.pessoas.telefone}`} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-600 px-3 py-1.5 text-white">
                  WhatsApp
                </a>
              )}
              <form action={registrarContato}>
                <input type="hidden" name="acompanhamentoId" value={a.id} />
                <button className="rounded-lg border border-slate-300 px-3 py-1.5">Falei com ele(a)</button>
              </form>
              <form action={registrarContato}>
                <input type="hidden" name="acompanhamentoId" value={a.id} />
                <input type="hidden" name="concluir" value="1" />
                <button className="rounded-lg border border-slate-300 px-3 py-1.5">Concluir</button>
              </form>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
