import Link from "next/link";

export const quando = (iso: string, fuso = "America/Sao_Paulo") =>
  new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: fuso });

export function Cabecalho({ titulo, voltar }: { titulo: string; voltar?: string }) {
  return (
    <header className="flex items-center gap-3">
      {voltar && (
        <Link href={voltar} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-200" aria-label="Voltar">
          ←
        </Link>
      )}
      <h1 className="text-xl font-semibold">{titulo}</h1>
    </header>
  );
}

export function SemLogin() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
      <p className="mb-3">Entre na sua conta pra ver suas células.</p>
      <Link href="/login?volta=/celulas" className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white">
        Entrar
      </Link>
    </div>
  );
}

export function Numero({ rotulo, valor, alerta }: { rotulo: string; valor: string | number; alerta?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${alerta ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"}`}>
      <div className="text-xs text-slate-500">{rotulo}</div>
      <div className={`text-lg font-semibold ${alerta ? "text-red-700" : ""}`}>{valor}</div>
    </div>
  );
}

/** Horário atual (fora do render para o lint de pureza; as páginas são dinâmicas). */
export const agoraMs = () => Date.now();
