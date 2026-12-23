const TONS = ["#d9c9b4", "#c3cfc0", "#d8bfb0", "#bcc7cf", "#d3cba9", "#cdbfcb"];

/** Bolinha com as iniciais. No painel cada pessoa tem sempre o mesmo tom. */
export function Avatar({ nome, grande }: { nome: string; grande?: boolean }) {
  const partes = nome.replace(/^(pr|pra|ap|bp|dc)\.?\s+/i, "").replace(/[([].*?[)\]]/g, "").trim().split(/\s+/);
  const iniciais = (partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : "");
  const tom = TONS[[...nome].reduce((s, c) => s + c.charCodeAt(0), 0) % TONS.length];
  return <span style={{ "--tom": tom } as React.CSSProperties} className={`avatar ${grande ? "avatar-grande" : ""}`} aria-hidden>{iniciais.toUpperCase()}</span>;
}

/** Várias pessoas empilhadas, com o que sobra em número. */
export function Avatares({ nomes, max = 4 }: { nomes: string[]; max?: number }) {
  return (
    <span className="avatares" role="img" aria-label={nomes.join(", ")} data-dica={nomes.slice(0, 6).join(", ")}>
      {nomes.slice(0, max).map((n, i) => <Avatar key={i} nome={n} />)}
      {nomes.length > max && <span className="avatar" aria-hidden>+{nomes.length - max}</span>}
    </span>
  );
}
