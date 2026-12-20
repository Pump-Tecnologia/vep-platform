import Link from "next/link";
import { PRODUTO } from "@/lib/produto";

export default function MinisteriosLayout({ children }: LayoutProps<"/ministerios">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white">
        <nav className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 py-3 text-sm">
          <Link href="/ministerios" className="font-semibold">
            {PRODUTO.nome} · Ministérios
          </Link>
          <Link href="/ministerios/minha-escala" className="text-slate-600">
            Minha escala
          </Link>
          <Link href="/ministerios/disponibilidade" className="text-slate-600">
            Disponibilidade
          </Link>
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">{children}</main>
    </div>
  );
}
