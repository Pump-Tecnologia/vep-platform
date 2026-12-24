import "server-only";
import * as webpush from "web-push";
import { supabaseAdmin } from "@/lib/supabase/admin";

let configurado = false;
function configurar() {
  if (configurado) return true;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? VAPID_PUBLIC_KEY;
  if (!pub || !VAPID_PRIVATE_KEY) return false;
  webpush.setVapidDetails(VAPID_SUBJECT ?? "mailto:contato@example.com", pub, VAPID_PRIVATE_KEY);
  configurado = true;
  return true;
}

const LOTE = 50;
const DOZE_HORAS = 60 * 60 * 12;

/**
 * Envia as notificações vencidas e ainda não enviadas. Quem não tem
 * dispositivo inscrito só vê a notificação dentro do app (sino).
 * Com expira_em, o push não chega depois do prazo ("começa em 15 min").
 * Inscrição que retorna 404/410 é removida; outras falhas contam até 5.
 */
export async function enviarPendentes(limite = 500) {
  const db = supabaseAdmin();
  const pushAtivo = configurar();
  const { data: pendentes, error } = await db
    .from("notificacoes")
    .select("id, pessoa_id, titulo, corpo, url, expira_em")
    .is("enviada_em", null)
    .lte("agendada_para", new Date().toISOString())
    .order("agendada_para")
    .limit(limite);
  if (error) throw error;

  let enviadas = 0;
  let dispositivos = 0;
  // Marca lote a lote: se o próximo falhar, quem já recebeu não recebe de novo
  for (let k = 0; k < (pendentes ?? []).length; k += LOTE) {
    const lote = pendentes!.slice(k, k + LOTE);
    const { data: inscricoes } = pushAtivo
      ? await db.from("push_inscricoes").select("id, pessoa_id, endpoint, p256dh, auth, falhas").in("pessoa_id", [...new Set(lote.map((n) => n.pessoa_id))])
      : { data: [] };
    await Promise.all(
      lote.flatMap((n) => {
        const ttl = n.expira_em ? Math.floor((Date.parse(n.expira_em) - Date.now()) / 1000) : DOZE_HORAS;
        if (ttl <= 0) return [];
        const payload = JSON.stringify({ id: n.id, titulo: n.titulo, corpo: n.corpo, url: n.url ?? "/" });
        return (inscricoes ?? []).filter((i) => i.pessoa_id === n.pessoa_id).map(async (i) => {
          try {
            await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, payload, { TTL: Math.min(ttl, DOZE_HORAS) });
            dispositivos++;
          } catch (e) {
            const status = (e as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410 || i.falhas >= 4) {
              await db.from("push_inscricoes").delete().eq("id", i.id);
            } else {
              await db.from("push_inscricoes").update({ falhas: i.falhas + 1 }).eq("id", i.id);
            }
          }
        });
      }),
    );
    const { error: falhou } = await db.from("notificacoes").update({ enviada_em: new Date().toISOString() }).in("id", lote.map((n) => n.id));
    if (falhou) throw falhou;
    enviadas += lote.length;
  }
  return { enviadas, dispositivos };
}
