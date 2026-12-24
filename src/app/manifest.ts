import type { MetadataRoute } from "next";
import { PRODUTO } from "@/lib/produto";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PRODUTO.nome,
    short_name: PRODUTO.nome,
    start_url: "/app",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    id: "/app",
    lang: "pt-BR",
    orientation: "portrait",
    icons: [
      { src: "/icones/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/recorte.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Eventos e ingressos", url: "/app/eventos" },
      { name: "Agenda", url: "/app/agenda" },
    ],
  };
}
