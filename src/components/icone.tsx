import { ICONES } from "./icones";

export type NomeIcone = keyof typeof ICONES;

export function Icone({ nome, cheio, className = "icone" }: { nome: NomeIcone; cheio?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden data-cheio={cheio || undefined} className={`shrink-0 ${className}`}>
      <path d={ICONES[nome][cheio ? 1 : 0]} />
    </svg>
  );
}
