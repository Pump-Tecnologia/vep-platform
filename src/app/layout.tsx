import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";
import { Dica } from "@/components/dica";
import { PRODUTO } from "@/lib/produto";

// Fonte do sistema: pra trocar, troque o import e esta linha. As cores ficam em tema.css.
const fonte = Schibsted_Grotesk({ variable: "--fonte", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: PRODUTO.nome, template: `%s | ${PRODUTO.nome}` },
  description: PRODUTO.descricao,
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icones/192.png", apple: "/icones/apple.png" },
  appleWebApp: { capable: true, title: PRODUTO.nome },
};

export const viewport: Viewport = { themeColor: "#21483b", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${fonte.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Dica />
      </body>
    </html>
  );
}
