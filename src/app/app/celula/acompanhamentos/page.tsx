import { Carregando, Vazio } from "@/components/ui";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { diaDe, diaEMes } from "@/lib/app/datas";
import { linkWhats } from "@/lib/format";
import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { registrarContato } from "@/modulos/celulas/acoes";
import { Cabecalho, agoraMs } from "@/modulos/celulas/ui";

export const metadata = { title: "Acompanhamentos" };

export default function AcompanhamentosPage() {
  return (
    <>
      <Cabecalho titulo="Pessoas pra ligar" voltar="/app/celula" />
      <Suspense fallback={<Carregando />}>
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
  if (!lista.length) return <Vazio>Tudo em dia</Vazio>;

  return (
    <ul className="toques">
      {lista.map((a) => {
        const atrasado = !a.ultimo_contato && new Date(a.prazo).getTime() < agoraMs();
        const dia = (iso: string) => diaEMes(diaDe(iso));
        return (
          <li key={a.id} className="bloco flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Avatar nome={a.pessoas.nome} />
              <div className="min-w-0 flex-1"><strong className="block text-[17px]">{a.pessoas.nome}</strong><span className="block text-sm text-suave first-letter:uppercase">{a.motivo}</span></div>
              <span className={`etiqueta ${atrasado ? "!text-erro" : ""}`}>{a.ultimo_contato ? `Falou ${dia(a.ultimo_contato)}` : atrasado ? "Atrasado" : `Até ${dia(a.prazo)}`}</span>
            </div>
            <div className="flex gap-2">
              {a.pessoas.telefone && <a href={linkWhats(a.pessoas.telefone)} target="_blank" rel="noreferrer" className="pilula preta"><span>Chamar</span><span><Icone nome="whatsapp" cheio /></span></a>}
              <form action={registrarContato}><input type="hidden" name="acompanhamentoId" value={a.id} /><button className="redondo claro !h-[54px] !w-[54px]" aria-label="Já falei"><Icone nome="telefone" /></button></form>
              <form action={registrarContato}><input type="hidden" name="acompanhamentoId" value={a.id} /><input type="hidden" name="concluir" value="1" /><button className="redondo claro !h-[54px] !w-[54px]" aria-label="Concluir"><Icone nome="salvar" /></button></form>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
