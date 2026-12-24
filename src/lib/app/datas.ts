/** Datas do app, no horário de Brasília (célula passa o fuso dela). */
const TZ = "America/Sao_Paulo";
export const diaDe = (iso: string | number | Date, fuso = TZ) => new Date(iso).toLocaleDateString("en-CA", { timeZone: fuso });
export const horaDe = (iso: string, fuso = TZ) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: fuso, hour: "2-digit", minute: "2-digit" });
const meioDia = (dia: string) => new Date(`${dia}T12:00:00-03:00`);

/** "Hoje", "Amanhã" ou "sábado, 6 de fev." */
export function nomeDoDia(dia: string, agora = Date.now()) {
  if (dia === diaDe(agora)) return "Hoje";
  if (dia === diaDe(agora + 864e5)) return "Amanhã";
  return meioDia(dia).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "numeric", month: "short" });
}
/** "Sábado", sem o "-feira". */
export const semanaCheia = (dia: string) => { const s = meioDia(dia).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long" }).split("-")[0]; return s[0].toUpperCase() + s.slice(1); };
/** "6 de fev" */
export const diaEMes = (dia: string) => meioDia(dia).toLocaleDateString("pt-BR", { timeZone: TZ, day: "numeric", month: "short" }).replace(".", "");
export const semanaCurta = (dia: string) => meioDia(dia).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "short" }).replace(".", "");
export const numeroDoDia = (dia: string) => dia.slice(8);
export const mesCurto = (dia: string) => meioDia(dia).toLocaleDateString("pt-BR", { timeZone: TZ, month: "short" }).replace(".", "");

/** "Fevereiro", de 2027-02 */
export const mesCheio = (mes: string) => { const s = meioDia(`${mes}-01`).toLocaleDateString("pt-BR", { timeZone: TZ, month: "long" }); return s[0].toUpperCase() + s.slice(1); };

/** "6 a 9 de fev" ou "6 de fev" */
/** Vazio enquanto o evento não tem data. */
export function periodo(inicio: string | null, fim: string | null) {
  if (!inicio || !fim) return "";
  const [a, b] = [diaDe(inicio), diaDe(fim)];
  const f = (d: string) => meioDia(d).toLocaleDateString("pt-BR", { timeZone: TZ, day: "numeric", month: "short" }).replace(".", "");
  if (a === b) return f(a);
  return a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))} a ${f(b)}` : `${f(a)} a ${f(b)}`;
}
/** Dias inteiros até a data, contando pelo calendário. */
export const diasAte = (iso: string, agora = Date.now()) => Math.round((Date.parse(diaDe(iso)) - Date.parse(diaDe(agora))) / 864e5);
export function haQuanto(iso: string, agora = Date.now()) {
  const min = Math.max(0, Math.floor((agora - Date.parse(iso)) / 6e4));
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.floor(min / 60)} h`;
  const d = Math.floor(min / 1440);
  return d === 1 ? "ontem" : d < 7 ? `${d} dias` : new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "numeric", month: "short" });
}
export const agoraMs = () => Date.now();
