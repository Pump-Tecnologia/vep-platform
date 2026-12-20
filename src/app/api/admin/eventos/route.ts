import { NextResponse, type NextRequest } from "next/server";
import { exigirEquipeApi } from "@/lib/auth";
import { configSchema, ConfigError, salvarConfig } from "@/lib/evento-config";
import { responderErro } from "@/lib/api";

/** Cria evento com tipos, lotes, preços e ônibus. */
export async function POST(req: NextRequest) {
  try {
    const parsed = configSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    await exigirEquipeApi(parsed.data.evento.igreja_id, ["secretaria"]);
    const id = await salvarConfig(parsed.data);
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    if (err instanceof ConfigError) return NextResponse.json({ error: err.message }, { status: 422 });
    return responderErro(err);
  }
}
