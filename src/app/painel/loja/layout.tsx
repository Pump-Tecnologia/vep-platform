import { Espaco } from "@/components/ui";

export default function LojaLayout({ children }: LayoutProps<"/painel/loja">) {
  return <Espaco area="loja">{children}</Espaco>;
}
