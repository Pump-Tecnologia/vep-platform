"use client";

import { Acao } from "@/components/acao";
export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rounded-xl bg-erro-leve p-4">
      <p className="font-medium text-erro">Não deu certo.</p>
      <p className="text-sm text-erro">{error.digest ? "Tenta de novo; se continuar, chama a liderança." : error.message}</p>
      <Acao onClick={reset} icone="atualizar" rotulo="Tentar de novo" tom="suave" />
    </div>
  );
}
