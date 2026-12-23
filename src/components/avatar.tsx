/** Bolinha com as iniciais. */
export function Avatar({ nome, grande }: { nome: string; grande?: boolean }) {
  const partes = nome.replace(/^(pr|pra|ap|bp|dc)\.?\s+/i, "").replace(/[([].*?[)\]]/g, "").trim().split(/\s+/);
  const iniciais = (partes[0]?.[0] ?? "") + (partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : "");
  return <span className={`avatar ${grande ? "avatar-grande" : ""}`} aria-hidden>{iniciais.toUpperCase()}</span>;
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
