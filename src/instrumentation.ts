/** Texto padrão das validações em português. A mensagem escrita no próprio schema continua valendo. */
export async function register() {
  const { z } = await import("zod");
  z.config({
    customError: (i) => {
      if (i.code === "too_small") return i.origin === "string" ? `Faltou preencher: mínimo de ${i.minimum} letras.` : `O mínimo é ${i.minimum}.`;
      if (i.code === "too_big") return i.origin === "string" ? `Texto longo demais: máximo de ${i.maximum} letras.` : `O máximo é ${i.maximum}.`;
      return "Confira os campos: tem algo faltando ou inválido.";
    },
  });
}
