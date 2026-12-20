import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ministerioDaPagina } from "@/lib/ministerios/acesso";
import { criarModelo, desativarModelo, salvarFuncao } from "../../acoes";
import { Cabecalho, Cartao, DIAS, botao, botaoSec, campo, rotulo } from "../../ui";

export default function Page({ params }: PageProps<"/ministerios/[id]/configuracoes">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Config params={params} />
    </Suspense>
  );
}

async function Config({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { m } = await ministerioDaPagina(id, true);
  const db = supabaseAdmin();
  const [{ data: funcoes }, { data: modelos }] = await Promise.all([
    db.from("ministerio_funcoes").select("id, nome, vagas_padrao").eq("ministerio_id", id).eq("ativa", true).order("ordem"),
    db.from("agenda_modelos").select("id, tipo, titulo, dia_semana, horario, duracao_min").eq("ministerio_id", id).eq("ativo", true).order("dia_semana"),
  ]);

  return (
    <>
      <Cabecalho titulo={`Configurar · ${m.nome}`} voltar={`/ministerios/${id}`} />

      <Cartao>
        <h2 className="mb-1 font-semibold">Funções e vagas por culto</h2>
        <p className="mb-3 text-sm text-slate-600">Vagas = quantas pessoas dessa função a escala automática coloca em cada culto.</p>
        <ul className="flex flex-col gap-2">
          {(funcoes ?? []).map((f) => (
            <li key={f.id}>
              <form action={salvarFuncao} className="flex gap-2">
                <input type="hidden" name="ministerioId" value={id} />
                <input type="hidden" name="funcaoId" value={f.id} />
                <input name="nome" defaultValue={f.nome} className={`${campo} flex-1`} />
                <input name="vagas" type="number" min={0} max={20} defaultValue={f.vagas_padrao} className={`${campo} w-20`} aria-label="Vagas" />
                <button className={botaoSec}>Salvar</button>
              </form>
            </li>
          ))}
          <li>
            <form action={salvarFuncao} className="flex gap-2">
              <input type="hidden" name="ministerioId" value={id} />
              <input name="nome" required placeholder="Nova função" className={`${campo} flex-1`} />
              <input name="vagas" type="number" min={0} max={20} defaultValue={1} className={`${campo} w-20`} aria-label="Vagas" />
              <button className={botao}>Adicionar</button>
            </form>
          </li>
        </ul>
      </Cartao>

      <Cartao>
        <h2 className="mb-1 font-semibold">Agenda fixa</h2>
        <p className="mb-3 text-sm text-slate-600">O app cria sozinho os cultos e ensaios das próximas semanas a partir daqui.</p>
        <ul className="mb-3 flex flex-col gap-2">
          {(modelos ?? []).map((mo) => (
            <li key={mo.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span>
                <b>{mo.titulo}</b> · {rotulo(mo.tipo)} · {DIAS[mo.dia_semana]} {String(mo.horario).slice(0, 5)} · {mo.duracao_min} min
              </span>
              <form action={desativarModelo}>
                <input type="hidden" name="ministerioId" value={id} />
                <input type="hidden" name="modeloId" value={mo.id} />
                <button className="text-sm text-red-600">remover</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={criarModelo} className="grid grid-cols-2 gap-2">
          <input type="hidden" name="ministerioId" value={id} />
          <input name="titulo" required placeholder="Ex.: Culto de domingo" className={`${campo} col-span-2`} />
          <select name="tipo" className={campo} defaultValue="culto">
            <option value="culto">Culto</option>
            <option value="ensaio">Ensaio</option>
            <option value="outro">Outro</option>
          </select>
          <select name="diaSemana" className={campo} defaultValue="0">
            {DIAS.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
          <input type="time" name="hora" required className={campo} />
          <input type="number" name="duracaoMin" defaultValue={120} min={15} className={campo} aria-label="Duração (min)" />
          <button className={`${botao} col-span-2`}>Adicionar</button>
        </form>
      </Cartao>
    </>
  );
}
