/** Fileiras do leque: distância do centro e abertura (graus pra cada lado). */
const FILEIRAS = [[205, 60], [318, 63], [431, 57], [544, 44]] as const;
const LARGURA = 72;
const CENTRO = { x: 400, y: -40 };

/**
 * Posição de cada lugar em volta do palco, já na ordem da esquerda pra direita.
 * Passou do que cabe, devolve null e a tela usa a grade.
 */
export function posicoes(n: number) {
  const rad = Math.PI / 180;
  const cabe = FILEIRAS.map(([r, a]) => Math.floor((2 * a * rad * r) / LARGURA) + 1);
  let fileiras = 1;
  while (fileiras < FILEIRAS.length && cabe.slice(0, fileiras).reduce((s, c) => s + c, 0) < n) fileiras++;
  const total = cabe.slice(0, fileiras).reduce((s, c) => s + c, 0);
  if (!n || n > total) return null;

  // Reparte na proporção do que cabe; o que sobra do arredondamento vai pra fileira de trás
  const usa = cabe.slice(0, fileiras).map((c) => Math.floor((c * n) / total));
  for (let falta = n - usa.reduce((s, c) => s + c, 0), i = fileiras - 1; falta > 0; i = (i - 1 + fileiras) % fileiras) if (usa[i] < cabe[i]) { usa[i]++; falta--; }

  const pontos = usa.flatMap((k, i) => {
    const [r, abertura] = FILEIRAS[i];
    return Array.from({ length: k }, (_, j) => {
      const graus = k === 1 ? 0 : -abertura + (2 * abertura * j) / (k - 1);
      return { graus, x: arred(CENTRO.x + r * Math.sin(graus * rad)), y: arred(CENTRO.y + r * Math.cos(graus * rad)), giro: arred(-graus) };
    });
  });
  return { pontos: pontos.sort((a, b) => a.graus - b.graus || a.y - b.y), altura: FILEIRAS[fileiras - 1][0] + CENTRO.y + 48 };
}

// Servidor e navegador precisam escrever o mesmo número
const arred = (v: number) => Math.round(v * 100) / 100;
