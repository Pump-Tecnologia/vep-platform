import Link from "next/link";

/** Anterior/próxima mantendo os filtros da URL. */
export function Paginacao({ base, filtros, pagina, porPagina, total }: { base: string; filtros: Record<string, string>; pagina: number; porPagina: number; total: number }) {
  const ultima = Math.max(1, Math.ceil(total / porPagina));
  if (ultima === 1) return null;
  const url = (n: number) => `${base}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(filtros).filter(([, v]) => v)), p: String(n) })}`;
  return (
    <nav className="flex items-center justify-between text-sm" aria-label="Páginas">
      {pagina > 1 ? <Link href={url(pagina - 1)} className="underline">Anterior</Link> : <span />}
      <span className="text-slate-500">Página {pagina} de {ultima}</span>
      {pagina < ultima ? <Link href={url(pagina + 1)} className="underline">Próxima</Link> : <span />}
    </nav>
  );
}

/** Primeiro valor de cada parâmetro da URL. */
export function lerBusca<C extends string>(sp: Record<string, string | string[] | undefined>, campos: C[]) {
  const um = (c: string) => String([sp[c]].flat()[0] ?? "").trim().slice(0, 100);
  return {
    filtros: Object.fromEntries(campos.map((c) => [c, um(c)])) as Record<C, string>,
    pagina: Math.min(10000, Math.max(1, Math.floor(Number(um("p"))) || 1)),
  };
}
