"use client";

import dynamic from "next/dynamic";

// Check-in depende de localStorage, câmera e estado de rede: só no navegador.
const CheckinApp = dynamic(() => import("./checkin-app").then((m) => m.CheckinApp), {
  ssr: false,
  loading: () => <p className="text-suave">Abrindo check-in…</p>,
});

export function CheckinLoader(props: { eventoId: string }) {
  return <CheckinApp {...props} />;
}
