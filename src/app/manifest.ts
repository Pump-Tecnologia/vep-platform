import type { MetadataRoute } from "next";
import { PRODUTO } from "@/lib/produto";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PRODUTO.nome,
    short_name: PRODUTO.nome,
    start_url: "/app",
    display: "standalone",
    background_color: "#f7f9f7",
    theme_color: "#21483b",
    icons: [],
  };
}
