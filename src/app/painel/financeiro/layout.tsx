import { Espaco } from "@/components/ui";

export default function FinanceiroLayout({ children }: LayoutProps<"/painel/financeiro">) {
  return <Espaco area="financeiro">{children}</Espaco>;
}
