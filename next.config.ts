import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  /** Endereços antigos: links já enviados em notificações e favoritos da equipe continuam valendo. */
  async redirects() {
    const de = (source: string, destination: string) => ({ source, destination, permanent: false });
    const id = "([0-9a-f-]{36})";
    return [
      de("/admin/pedidos/:path*", "/painel/financeiro/pedidos/:path*"),
      de("/admin/:path*", "/painel/:path*"),
      de("/app/ingressos", "/app/eventos"),
      de("/celulas/painel", "/painel/celulas"),
      de("/celulas/nova", "/painel/celulas/nova"),
      de("/celulas/estudos", "/painel/celulas/estudos"),
      de("/celulas/estudos/:id", "/app/estudos/:id"),
      de("/celulas/saude/:id", "/painel/celulas/saude/:id"),
      de("/celulas/:path*", "/app/celula/:path*"),
      de("/escola/:path*", "/app/escola/:path*"),
      de("/ministerios/minha-escala", "/app/escala"),
      de("/ministerios/disponibilidade", "/app/disponibilidade"),
      de("/ministerios/compromissos/:id", "/app/compromissos/:id"),
      de(`/ministerios/:id${id}/:path*`, "/painel/ministerios/:id/:path*"),
      de("/ministerios", "/app/escala"),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
