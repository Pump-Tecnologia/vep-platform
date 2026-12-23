import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icone, type NomeIcone } from "./icone";

type Tom = "cheio" | "suave" | "perigo" | "faixa";
interface Base {
  icone: NomeIcone;
  /** O que o botão faz. Leitor de tela lê, e aparece ao passar o mouse ou segurar o dedo. */
  rotulo: string;
  tom?: Tom;
  /** Só pra dado que muda a decisão, como o valor a cobrar. Nome da ação vai no rotulo. */
  children?: ReactNode;
  className?: string;
}

const classe = (tom: Tom, extra = "") => `acao acao-${tom} ${extra}`;

/** Botão padrão do sistema: ícone, sem texto. Com href vira link. */
export function Acao({ icone, rotulo, tom = "cheio", children, className, href, externo, ...resto }: Base & { href?: string; externo?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">) {
  const dentro = <><Icone nome={icone} />{children && <span>{children}</span>}</>;
  const comum = { className: classe(tom, className), "aria-label": rotulo, "data-dica": rotulo };
  if (href && externo) return <a href={href} target="_blank" rel="noreferrer" {...comum}>{dentro}</a>;
  if (href) return <Link href={href} {...comum}>{dentro}</Link>;
  return <button {...resto} {...comum}>{dentro}</button>;
}

/** <summary> com a cara de Acao: abre um formulário no lugar. */
export function AcaoAbre({ icone, rotulo, tom = "suave", className }: Omit<Base, "children">) {
  return (
    <summary className={classe(tom, className)} aria-label={rotulo} data-dica={rotulo}>
      <Icone nome={icone} className="icone fechado" />
      <Icone nome="fechar" className="icone aberto" />
    </summary>
  );
}
