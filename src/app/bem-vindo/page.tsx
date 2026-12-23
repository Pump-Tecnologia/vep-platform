import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { sessaoNova } from "@/lib/app/conta";
import { lerUsuario } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormBemVindo } from "./form";

export const metadata = { title: "Bem-vindo" };

export default function BemVindoPage() {
  return <Espaco area="igreja" estreito><Suspense fallback={<FaixaVazia />}><BemVindo /></Suspense></Espaco>;
}

async function BemVindo() {
  const { usuario } = await lerUsuario();
  if (usuario) redirect("/app");
  if (!(await sessaoNova())) redirect("/login");
  const { data } = await supabaseAdmin().from("igrejas").select("id, nome, cidade").eq("ativa", true).order("sede_id", { nullsFirst: true }).order("nome");
  return (
    <>
      <Faixa titulo="Que bom ter você aqui" arte="igreja" />
      <FormBemVindo igrejas={data ?? []} />
    </>
  );
}
