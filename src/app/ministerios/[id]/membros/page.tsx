import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ministerioDaPagina } from "@/lib/ministerios/acesso";
import { adicionarMembro, atualizarMembro } from "../../acoes";
import { Cabecalho, Cartao, Selo, agoraIso, botao, botaoSec, campo } from "../../ui";

export default function Page({ params }: PageProps<"/ministerios/[id]/membros">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Membros params={params} />
    </Suspense>
  );
}

async function Membros({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { m } = await ministerioDaPagina(id, true);
  const db = supabaseAdmin();
  const desde = new Date(Date.parse(agoraIso()) - 60 * 86_400_000).toISOString();
  const [{ data: membros }, { data: funcoes }, { data: mf }, { data: escalas }] = await Promise.all([
    db.from("ministerio_membros").select("pessoa_id, funcao, status, desde, pessoas(nome, telefone)").eq("ministerio_id", id),
    db.from("ministerio_funcoes").select("id, nome").eq("ministerio_id", id).eq("ativa", true).order("ordem"),
    db.from("membro_funcoes").select("pessoa_id, funcao_id").eq("ministerio_id", id),
    db
      .from("escalas")
      .select("pessoa_id, compromissos!inner(ministerio_id, inicio)")
      .eq("compromissos.ministerio_id", id)
      .gte("compromissos.inicio", desde)
      .neq("status", "recusado"),
  ]);
  const ordem = { lider: 0, auxiliar: 1, membro: 2 } as Record<string, number>;
  const lista = (membros ?? [])
    .map((x) => ({ ...x, p: x.pessoas as unknown as { nome: string; telefone: string | null } }))
    .sort((a, b) => (a.status === "saiu" ? 1 : 0) - (b.status === "saiu" ? 1 : 0) || ordem[a.funcao] - ordem[b.funcao] || a.p.nome.localeCompare(b.p.nome));
  const qtd = new Map<string, number>();
  for (const e of escalas ?? []) qtd.set(e.pessoa_id, (qtd.get(e.pessoa_id) ?? 0) + 1);

  return (
    <>
      <Cabecalho titulo={`Membros · ${m.nome}`} voltar={`/ministerios/${id}`} />

      <Cartao>
        <h2 className="mb-2 font-semibold">Adicionar pessoa</h2>
        <form action={adicionarMembro} className="flex flex-wrap gap-2">
          <input type="hidden" name="ministerioId" value={id} />
          <input name="nome" required placeholder="Nome" className={`${campo} flex-1`} />
          <input name="telefone" required placeholder="WhatsApp com DDD" inputMode="tel" className={`${campo} w-48`} />
          <button className={botao}>Adicionar</button>
        </form>
        <p className="mt-2 text-xs text-slate-500">Entra como “em teste”. Se o telefone já existe no cadastro, usa a mesma pessoa.</p>
      </Cartao>

      <ul className="flex flex-col gap-2">
        {lista.map((x) => {
          const minhas = new Set((mf ?? []).filter((f) => f.pessoa_id === x.pessoa_id).map((f) => f.funcao_id));
          return (
            <li key={x.pessoa_id}>
              <details className="rounded-xl border border-slate-200 bg-white p-3">
                <summary className="flex cursor-pointer items-center justify-between gap-2">
                  <span>
                    <span className="font-medium">{x.p.nome}</span>
                    <span className="block text-xs text-slate-500">
                      {(funcoes ?? []).filter((f) => minhas.has(f.id)).map((f) => f.nome).join(", ") || "sem função"} · {qtd.get(x.pessoa_id) ?? 0} escalas em 60 dias
                    </span>
                  </span>
                  <span className="flex gap-1">
                    {x.funcao !== "membro" && <Selo s={x.funcao} />}
                    <Selo s={x.status} />
                  </span>
                </summary>
                <form action={atualizarMembro} className="mt-3 flex flex-col gap-3">
                  <input type="hidden" name="ministerioId" value={id} />
                  <input type="hidden" name="pessoaId" value={x.pessoa_id} />
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {(funcoes ?? []).map((f) => (
                      <label key={f.id} className="flex items-center gap-1 text-sm">
                        <input type="checkbox" name="funcoes" value={f.id} defaultChecked={minhas.has(f.id)} /> {f.nome}
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select name="status" defaultValue={x.status} className={campo}>
                      <option value="em_teste">Em teste</option>
                      <option value="ativo">Ativo</option>
                      <option value="afastado">Afastado</option>
                      <option value="saiu">Saiu</option>
                    </select>
                    <select name="funcao" defaultValue={x.funcao} className={campo}>
                      <option value="membro">Membro</option>
                      <option value="auxiliar">Auxiliar</option>
                      <option value="lider">Líder</option>
                    </select>
                    <button className={botaoSec}>Salvar</button>
                  </div>
                  {x.p.telefone && (
                    <a href={`https://wa.me/55${x.p.telefone.replace(/^55/, "")}`} target="_blank" rel="noopener noreferrer" className="text-sm text-emerald-700 underline">
                      Chamar no WhatsApp
                    </a>
                  )}
                </form>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
