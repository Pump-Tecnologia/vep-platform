import { PRODUTO } from "@/lib/produto";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-3 p-6">
      <h1 className="text-3xl font-semibold">{PRODUTO.nome}</h1>
      <p className="text-slate-600">{PRODUTO.descricao}</p>
    </main>
  );
}
