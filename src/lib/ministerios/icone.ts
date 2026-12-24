import type { NomeIcone } from "@/components/icone";

const POR_NOME: [RegExp, NomeIcone][] = [
  [/viol|guitar|baixo|louvor/i, "violao"],
  [/teclad|piano/i, "teclado"],
  [/bater|percuss|cajon/i, "musicas"],
  [/ministr|voc(al|ais)|voz|cant/i, "microfone"],
  [/\bsom\b|áudio|audio/i, "som"],
  [/proje|slide|tel[aã]o/i, "projecao"],
  [/m[ií]dia|c[aâ]mera|v[ií]deo|transmiss|foto/i, "filmar"],
  [/estaciona/i, "carro"],
  [/recep|vindas|porta|visitante/i, "aceno"],
  [/kids|crian|infantil|ber[cç]/i, "crianca"],
  [/interces|ora[cç]/i, "oracao"],
];

/** Ministério e função não têm imagem nem cor: o ícone sai do nome. */
export const iconeServir = (nome: string): NomeIcone => POR_NOME.find(([r]) => r.test(nome))?.[1] ?? "servir";
