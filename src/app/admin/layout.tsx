import Link from "next/link";
import { PRODUTO } from "@/lib/produto";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/admin" className="font-semibold">
            {PRODUTO.nome} · Equipe
          </Link>
          <nav className="flex gap-4 text-sm font-medium text-slate-600">
            <Link href="/admin">Eventos</Link>
            <Link href="/admin/loja">Loja</Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto w-full max-w-5xl flex-1 p-4">{children}</div>
    </div>
  );
}
