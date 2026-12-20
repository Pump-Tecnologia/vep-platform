"use client";

import dynamic from "next/dynamic";

// Check-in depende de localStorage, câmera e estado de rede: só no navegador.
const CheckinApp = dynamic(() => import("./checkin-app").then((m) => m.CheckinApp), {
  ssr: false,
  loading: () => <p className="text-slate-500">Abrindo check-in…</p>,
});

export function CheckinLoader(props: { eventoId: string; nome: string }) {
  return <CheckinApp {...props} />;
}
