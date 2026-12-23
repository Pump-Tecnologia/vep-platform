"use client";

export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4">
      <p className="font-medium text-red-800">Não deu certo.</p>
      <p className="text-sm text-red-700">{error.digest ? "Tenta de novo; se continuar, chama a liderança." : error.message}</p>
      <button onClick={reset} className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm">
        Tentar de novo
      </button>
    </div>
  );
}
