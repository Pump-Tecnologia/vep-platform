import Link from "next/link";
import { corEvento } from "@/lib/evento-visual";

/** Evento em um bloco: quanto falta e quanto das vagas já foi. */
export function CartaoEvento({ e, sobre }: { e: { id: string; nome: string; cor: string | null; /** null = sem data definida. */ dias: number | null; inscreve: boolean; confirmados: number; vagas: number | null }; sobre: string }) {
  return (
    <Link href={`/painel/eventos/${e.id}`} className="cartao-evento" data-espaco="evento" style={corEvento(e.cor)}>
      <span className="cartao-nome"><i className="cor-do-evento !mx-0" />{e.nome}</span>
      {e.dias !== null && <span className="grande">{e.dias > 0 ? <>{e.dias} <small>{e.dias === 1 ? "dia" : "dias"}</small></> : "Agora"}</span>}
      <span className="text-suave">{sobre}</span>
      {e.inscreve && (
        <>
          <span className="cartao-pe"><span><b>{e.confirmados}</b> confirmados</span>{e.vagas && <span>{e.vagas} vagas</span>}</span>
          {e.vagas && <span className="medidor"><i style={{ width: `${Math.min(100, (e.confirmados / e.vagas) * 100)}%` }} /></span>}
        </>
      )}
    </Link>
  );
}
