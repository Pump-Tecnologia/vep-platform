import { Suspense } from "react";
import { Barra } from "@/components/app/barra";
import { PRODUTO } from "@/lib/produto";

export const metadata = { title: { default: PRODUTO.nome, template: `%s | ${PRODUTO.nome}` } };

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 pb-24">{children}</main>
      <Suspense fallback={null}><Barra /></Suspense>
    </>
  );
}
