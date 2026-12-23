import { Icone } from "@/components/icone";
import { PRODUTO } from "@/lib/produto";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-3 p-6">
      <h1 className="text-3xl font-semibold">{PRODUTO.nome}</h1>
      <p className="text-suave">{PRODUTO.descricao}</p>
      {/* route handler: navegação completa, sem prefetch */}
      <a href="/entrar" aria-label="Entrar" data-dica="Entrar" className="acao acao-cheio acao-grande mt-4 self-start"><Icone nome="entrar" /></a>
    </main>
  );
}
