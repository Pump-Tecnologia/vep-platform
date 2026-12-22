import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Eventos da igreja que ainda não acabaram, para vincular produto (ex.: camiseta do evento). */
export async function eventosParaVinculo(igrejaId: string) {
  const { data } = await supabaseAdmin()
    .from("eventos")
    .select("id, nome")
    .eq("igreja_id", igrejaId)
    .in("status", ["rascunho", "publicado"])
    .order("inicio");
  return (data ?? []) as { id: string; nome: string }[];
}
