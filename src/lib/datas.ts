/** Datas (AAAA-MM-DD) no horário de Brasília. */
export const hojeBR = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
export const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
/** Instante em que o dia começa / termina em Brasília. */
export const inicioDoDia = (d: string) => `${d}T00:00:00-03:00`;
export const fimDoDia = (d: string) => `${d}T23:59:59.999-03:00`;
/** ISO de agora + n dias. */
export const daquiADias = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
export const FUSO = "America/Sao_Paulo";
/** Dia (AAAA-MM-DD) e hora (HH:MM) de um instante, em Brasília. */
export const diaDe = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: FUSO });
export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO });
/** "sábado, 6 de fevereiro" */
export const diaPorExtenso = (dia: string) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: FUSO });
/** Instante de um dia e hora digitados na tela. */
export const instante = (dia: string, hora: string) => `${dia}T${hora}:00-03:00`;

/** Evento sem data definida (inicio e fim vazios) nunca passou, a não ser que a equipe tenha encerrado. */
export const eventoPassou = (e: { fim: string | null; status?: string }, agora: number) => (e.fim ? Date.parse(e.fim) <= agora : e.status === "encerrado");
/** Dia que vale pra contar a idade no evento. Sem data definida, hoje. */
export const refIdade = (inicio: string | null) => (inicio ? new Date(inicio) : new Date());
