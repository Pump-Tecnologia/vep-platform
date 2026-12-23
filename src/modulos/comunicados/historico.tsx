import "server-only";
import { Vazio } from "@/components/ui";
import { FUSO } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";

const PUBLICO: Record<string, string> = { todos: "Todos", confirmados: "Confirmados", pendentes: "Pendentes", lideres: "Liderança" };

export async function Historico({ alvo, alvoId }: { alvo: "evento" | "ministerio"; alvoId: string }) {
  const { data } = await supabaseAdmin().from("comunicados").select("id, titulo, texto, publico, destinatarios, publicado_em, autor:pessoas(nome)").eq("alvo", alvo).eq("alvo_id", alvoId).order("publicado_em", { ascending: false }).limit(50);
  if (!data?.length) return <Vazio>Nada enviado ainda.</Vazio>;
  return (
    <ul className="flex flex-col gap-2">
      {data.map((c) => (
        <li key={c.id} className="superficie rounded-2xl px-5 py-4">
          <p className="font-semibold">{c.titulo}</p>
          <p className="whitespace-pre-line">{c.texto}</p>
          <p className="mt-1 text-sm text-suave">
            {new Date(c.publicado_em).toLocaleString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: FUSO })}, {PUBLICO[c.publico] ?? c.publico}: {c.destinatarios}
            {c.autor && `, ${(c.autor as unknown as { nome: string }).nome}`}
          </p>
        </li>
      ))}
    </ul>
  );
}
