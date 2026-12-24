/** Troca de tom da cifra. Sem dependência de servidor: a tela muda o tom na hora. */
const NOTA: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, "E#": 5, Fb: 4, "B#": 0, Cb: 11 };
const SUSTENIDOS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BEMOIS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const TONS_MAIORES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const TONS_MENORES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
const COM_BEMOL = new Set(["F", "Bb", "Eb", "Ab", "Db", "Gb", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm"]);

export const TOM = /^[A-G](#|b)?m?$/;
const ACORDE = /^([A-G](?:#|b)?)((?:maj|min|dim|aug|sus|add|m|M|º|°|ø|\+|-|#|b|\d|\(|\)|,|\/(?=[#b]?\d))*)(?:\/([A-G](?:#|b)?))?$/;
/** Compassos, repetições e separadores que podem ficar no meio dos acordes. */
const NEUTRO = /^(?:[|%\-–/.():]+|\(?\d+x\)?|\(?x\d+\)?)$/i;

const semitom = (tom: string) => NOTA[tom.replace(/m$/, "")];
const volta = (n: number) => ((n % 12) + 12) % 12;

/** Tom n semitons acima (ou abaixo), com o nome mais usado. */
export function transporTom(tom: string, n: number) {
  const menor = tom.endsWith("m");
  return (menor ? TONS_MENORES : TONS_MAIORES)[volta(semitom(tom) + n)] + (menor ? "m" : "");
}

function separar(token: string) {
  const [, antes, miolo, depois] = /^(\(?)(.*?)(\)?)$/.exec(token)!;
  if (ACORDE.test(token)) return { antes: "", acorde: token, depois: "" };
  return ACORDE.test(miolo) ? { antes, acorde: miolo, depois } : ACORDE.test(miolo + depois) ? { antes, acorde: miolo + depois, depois: "" } : null;
}

/** Leva a cifra de um tom pra outro. A letra não muda e cada acorde continua em cima da mesma sílaba. */
export function transporCifra(cifra: string, de: string, para: string) {
  if (!TOM.test(de) || !TOM.test(para)) return cifra;
  const n = volta(semitom(para) - semitom(de));
  if (!n) return cifra;
  const nomes = COM_BEMOL.has(para) ? BEMOIS : SUSTENIDOS;
  const nota = (x: string) => nomes[volta(NOTA[x] + n)];
  const mudar = (a: string) => a.replace(ACORDE, (_, raiz: string, tipo: string, baixo?: string) => nota(raiz) + tipo + (baixo ? `/${nota(baixo)}` : ""));

  return cifra
    .split("\n")
    .map((linha) => {
      const rotulo = /^\s*(?:\[[^\]]*[a-zà-ú]{2}[^\]]*\]|[A-ZÀ-Ú][\wÀ-ú ]+:)/.exec(linha)?.[0] ?? "";
      const tokens = [...linha.slice(rotulo.length).matchAll(/\S+/g)].map((m) => ({ coluna: rotulo.length + m.index, texto: m[0], acorde: separar(m[0]) }));
      if (!tokens.some((t) => t.acorde) || !tokens.every((t) => t.acorde || NEUTRO.test(t.texto))) {
        return linha.replace(/\[([^\]\s]+)\]/g, (inteiro, a: string) => (ACORDE.test(a) ? `[${mudar(a)}]` : inteiro));
      }
      return tokens.reduce((s, t) => {
        const texto = t.acorde ? t.acorde.antes + mudar(t.acorde.acorde) + t.acorde.depois : t.texto;
        const colado = s.length > 0 && !s.endsWith(" ") && t.coluna > 0 && linha[t.coluna - 1] === " ";
        return s.padEnd(Math.max(t.coluna, s.length + (colado ? 1 : 0))) + texto;
      }, rotulo);
    })
    .join("\n");
}

/** Tom que o violonista toca com o capotraste na casa: soa em `tom`, a mão faz o que volta daqui. */
export const tomComCapotraste = (tom: string, casa: number) => transporTom(tom, -casa);

/** Casas até a 7ª em que os acordes ficam abertos (C, G, D, A, E ou Am, Em, Dm), da mais baixa pra mais alta. */
export function capotrastesFaceis(tom: string) {
  const faceis = new Set(["C", "G", "D", "A", "E", "Am", "Em", "Dm"]);
  return Array.from({ length: 8 }, (_, casa) => ({ casa, tom: tomComCapotraste(tom, casa) })).filter((c) => faceis.has(c.tom));
}
