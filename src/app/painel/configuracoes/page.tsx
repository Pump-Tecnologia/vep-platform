import { Suspense } from "react";
import { redirect } from "next/navigation";
import { exigirArea } from "@/lib/painel";
import { SECOES_CONFIG } from "./secoes";

export default function ConfigPage() {
  return <Suspense><Primeira /></Suspense>;
}

async function Primeira() {
  const { u } = await exigirArea("config");
  return redirect(SECOES_CONFIG(u.permissoes)[0].href);
}
