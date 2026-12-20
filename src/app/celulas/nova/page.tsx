import { Suspense } from "react";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { estruturasGeridas } from "@/lib/celulas/acesso";
import { Cabecalho, SemLogin } from "../ui";
import { FormNovaCelula } from "../formularios";

export const metadata = { title: "Nova célula" };

export default function NovaCelulaPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <Cabecalho titulo="Nova célula" voltar="/celulas" />
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Conteudo />
      </Suspense>
    </main>
  );
}

async function Conteudo() {
  const pessoaId = await pessoaAtualId();
  if (!pessoaId) return <SemLogin />;
  const estruturas = await estruturasGeridas(pessoaId);
  if (!estruturas.length) return <p className="text-slate-600">Só pastores de rede, supervisores e a secretaria criam células.</p>;
  return <FormNovaCelula estruturas={estruturas} />;
}
