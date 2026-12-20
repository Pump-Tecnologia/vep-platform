import Link from "next/link";
import { PRODUTO } from "@/lib/produto";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-3 p-6">
      <h1 className="text-3xl font-semibold">{PRODUTO.nome}</h1>
      <p className="text-slate-600">{PRODUTO.descricao}</p>
      <Link href="/login" className="mt-4 self-start rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white">
        Entrar
      </Link>
    </main>
  );
}
