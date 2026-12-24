import type { ReactNode } from "react";
import Link from "next/link";
import { Icone, type NomeIcone } from "@/components/icone";
import { diaDe, mesCurto, numeroDoDia, semanaCheia } from "@/lib/app/datas";
import { corEvento } from "@/lib/evento-visual";

/** Folha de calendário. É o jeito de mostrar qualquer dia no app. */
export function Dia({ data, fuso, grande, claro }: { data: string; fuso?: string; grande?: boolean; claro?: boolean }) {
  const dia = diaDe(data, fuso);
  return <div className={`dia ${grande ? "dia-grande" : ""} ${claro ? "dia-claro" : ""}`}><b>{Number(numeroDoDia(dia))}</b><small>{mesCurto(dia)}</small></div>;
}

/** "Sábado a terça", ou só "Sábado". */
export function diasDaSemana(inicio: string, fim: string) {
  const [a, b] = [diaDe(inicio), diaDe(fim)];
  return a === b ? semanaCheia(a) : `${semanaCheia(a)} a ${semanaCheia(b).toLowerCase()}`;
}

/* eslint-disable @next/next/no-img-element -- a imagem vem do Storage, já no tamanho certo */

/** Bloco principal de quem tem identidade: evento, rede ou escola. Do branco pra imagem, da imagem pra cor. */
export function Capa({ cor, imagem, nome, topo, children, className = "" }: {
  cor?: string | null; imagem?: string | null;
  /** Nome escrito no meio quando não tem arte (a arte do evento já traz o nome). */
  nome?: string; topo?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <section className={`capa ${className}`} style={corEvento(cor)}>
      {imagem && <img src={imagem} alt={nome ?? ""} />}
      <div className="capa-topo">{topo}</div>
      <div className="capa-meio">{!imagem && nome && <strong className="capa-nome">{nome}</strong>}</div>
      {children && <div className="capa-base">{children}</div>}
    </section>
  );
}

export interface EventoCapa { nome: string; cor?: string | null; capa_url: string | null; inicio: string | null; fim: string | null; local: string | null }

/** Data e lugar do evento. Sem data definida no painel, fica só o lugar. */
export const TopoEvento = ({ e }: { e: EventoCapa }) => (
  <>
    {e.inicio && <Dia data={e.inicio} grande />}
    <div>
      {e.inicio && <strong>{diasDaSemana(e.inicio, e.fim ?? e.inicio)}</strong>}
      {e.local && (e.inicio ? <p>{e.local}</p> : <strong>{e.local}</strong>)}
    </div>
  </>
);

/** href deixa a capa inteira tocável (aí não pode ter outro link dentro). */
export function CapaEvento({ e, href, baixa, children }: { e: EventoCapa; href?: string; baixa?: boolean; children?: ReactNode }) {
  const capa = <Capa cor={e.cor} imagem={e.capa_url} nome={e.nome} topo={<TopoEvento e={e} />} className={`capa-arte ${baixa ? "capa-baixa" : ""}`}>{children}</Capa>;
  return href ? <Link href={href} className="capa-elo">{capa}</Link> : capa;
}

/** Capa pequena, duas por linha. */
export function Capinha({ href, cor, imagem, nome, titulo, sobre, inicio, fim }: {
  href: string; cor?: string | null; imagem?: string | null; /** Evento: o nome vem na arte. */ nome?: string;
  /** Célula e aula: o nome fica escrito embaixo. */ titulo?: string; sobre?: string; inicio?: string | null; fim?: string | null;
}) {
  return (
    <Link href={href} className={`capinha ${nome ? "capinha-arte" : ""}`} style={corEvento(cor)}>
      {imagem && <img src={imagem} alt={nome ?? ""} />}
      {!imagem && nome && <strong>{nome}</strong>}
      <div>
        {inicio && <Dia data={inicio} claro />}
        {inicio && <span>{diasDaSemana(inicio, fim ?? inicio)}</span>}
        {titulo && <span><strong>{titulo}</strong>{sobre && <small>{sobre}</small>}</span>}
      </div>
    </Link>
  );
}

export interface AtalhoApp { href: string; nome: string; icone: NomeIcone; externo?: boolean; /** Complemento curto que diz algo novo ("3 de 9"). Nunca repete o nome. */ nota?: ReactNode }
/** Grade de atalhos: ícone, nome e, só quando acrescenta, um complemento. */
export const Atalhos = ({ itens }: { itens: AtalhoApp[] }) => itens.length > 0 && (
  <nav className="atalhos">
    {itens.map((i) => {
      const dentro = <><Icone nome={i.icone} cheio /><span>{i.nome}{i.nota && <small>{i.nota}</small>}</span></>;
      // "#..." abre uma parte da mesma tela, então precisa ser link comum
      return i.externo || i.href.startsWith("#")
        ? <a key={i.nome} href={i.href} {...(i.externo ? { target: "_blank", rel: "noreferrer" } : {})}>{dentro}</a>
        : <Link key={i.nome} href={i.href}>{dentro}</Link>;
    })}
  </nav>
);
