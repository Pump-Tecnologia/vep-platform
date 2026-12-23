/** Datas (AAAA-MM-DD) no horário de Brasília. */
export const hojeBR = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
export const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
/** Instante em que o dia começa / termina em Brasília. */
export const inicioDoDia = (d: string) => `${d}T00:00:00-03:00`;
export const fimDoDia = (d: string) => `${d}T23:59:59.999-03:00`;
/** ISO de agora + n dias. */
export const daquiADias = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
