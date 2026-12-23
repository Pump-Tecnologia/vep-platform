import { NextResponse, type NextRequest } from "next/server";
import { criarInscricao, inscricaoSchema, InscricaoError } from "@/lib/inscricao";
import { AsaasError } from "@/lib/asaas/client";
import { contaLogada } from "@/lib/app/conta";

export async function POST(req: NextRequest) {
  const parsed = inscricaoSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos", campos: parsed.error.flatten() },
      { status: 400 },
    );
  }
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const r = await criarInscricao(parsed.data, { ip, conta: await contaLogada() });
    return NextResponse.json(r, { status: 201 });
  } catch (err) {
    if (err instanceof InscricaoError) return NextResponse.json({ error: err.message }, { status: 422 });
    if (err instanceof AsaasError) {
      console.error("asaas", err.status, err.body);
      return NextResponse.json({ error: `Pagamento: ${err.message}` }, { status: 502 });
    }
    console.error(err);
    return NextResponse.json({ error: "Erro inesperado, tente novamente." }, { status: 500 });
  }
}
