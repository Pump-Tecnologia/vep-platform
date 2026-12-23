import { Espaco } from "@/components/ui";

export default function PessoasLayout({ children }: LayoutProps<"/painel/pessoas">) {
  return <Espaco area="pessoas">{children}</Espaco>;
}
