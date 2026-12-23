import { Suspense } from "react";
import { Barra } from "@/components/app/barra";
import { Espaco } from "@/components/ui";
import { PRODUTO } from "@/lib/produto";

export const metadata = { title: { default: PRODUTO.nome, template: `%s | ${PRODUTO.nome}` } };

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <>
      <Espaco area="igreja" estreito>{children}</Espaco>
      <Suspense fallback={null}><Barra /></Suspense>
    </>
  );
}
