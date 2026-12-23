import { Espaco } from "@/components/ui";

export default function MinisteriosLayout({ children }: LayoutProps<"/painel/ministerios">) {
  return <Espaco area="ministerios">{children}</Espaco>;
}
