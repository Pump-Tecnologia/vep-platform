import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { usuarioAtual } from "@/lib/auth";

const Inscricao = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(5).max(100) }),
});

/** Registra o celular/navegador da pessoa logada para receber push. */
export async function POST(req: NextRequest) {
  const pessoaId = (await usuarioAtual())?.pessoaId;
  if (!pessoaId) return NextResponse.json({ error: "login necessário" }, { status: 401 });
  const corpo = Inscricao.safeParse(await req.json().catch(() => null));
  if (!corpo.success) return NextResponse.json({ error: "inscrição inválida" }, { status: 400 });
  const { endpoint, keys } = corpo.data;
  const { error } = await supabaseAdmin()
    .from("push_inscricoes")
    .upsert(
      { pessoa_id: pessoaId, endpoint, p256dh: keys.p256dh, auth: keys.auth, user_agent: req.headers.get("user-agent")?.slice(0, 300), falhas: 0 },
      { onConflict: "endpoint" },
    );
  if (error) return NextResponse.json({ error: "falha ao salvar" }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const pessoaId = (await usuarioAtual())?.pessoaId;
  if (!pessoaId) return NextResponse.json({ error: "login necessário" }, { status: 401 });
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (endpoint) await supabaseAdmin().from("push_inscricoes").delete().eq("endpoint", endpoint).eq("pessoa_id", pessoaId);
  return NextResponse.json({ ok: true });
}
