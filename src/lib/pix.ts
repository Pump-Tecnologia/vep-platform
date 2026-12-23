/** PIX copia e cola estático (padrão BR Code do Banco Central): sem valor, quem paga escolhe. */
export function pixEstatico(chave: string, nome: string, cidade: string) {
  const limpo = (s: string, max: number) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 .-]/g, "").trim().slice(0, max).trim();
  const campo = (id: string, v: string) => `${id}${String(v.length).padStart(2, "0")}${v}`;
  const base =
    campo("00", "01") + campo("26", campo("00", "br.gov.bcb.pix") + campo("01", chave.trim())) + campo("52", "0000") + campo("53", "986") + campo("58", "BR") +
    campo("59", limpo(nome, 25) || "IGREJA") + campo("60", limpo(cidade, 15) || "BRASIL") + campo("62", campo("05", "***")) + "6304";
  // CRC16-CCITT (0x1021, começa em 0xFFFF)
  let crc = 0xffff;
  for (let i = 0; i < base.length; i++) {
    crc ^= base.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return base + crc.toString(16).toUpperCase().padStart(4, "0");
}
