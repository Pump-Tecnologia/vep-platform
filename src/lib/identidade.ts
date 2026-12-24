import "server-only";
import { z } from "zod";
import { CORES_EVENTO } from "@/lib/evento-visual";

/** Só entra imagem que veio da nossa pasta: a URL vai pro app de todo mundo. */
const raiz = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/identidade/`;
const vazio = (v: unknown) => (v === "" || v === undefined ? null : v);
export const imagemIdentidade = z.preprocess(vazio, z.string().max(500).refine((v) => v.startsWith(raiz()), "Envie a imagem de novo.").nullable());
export const corIdentidade = z.preprocess(vazio, z.enum(CORES_EVENTO).nullable());
