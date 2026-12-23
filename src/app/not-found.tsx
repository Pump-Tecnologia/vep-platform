import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";

export default function NaoEncontrada() {
  return (
    <div className="grid flex-1 place-items-center content-center gap-5 px-6 py-24 text-center">
      <Icone nome="buscar" className="h-14 w-14 text-cor" />
      <h1 className="text-2xl font-bold">Página não encontrada</h1>
      <Acao href="/" icone="igreja" rotulo="Ir pro início" />
    </div>
  );
}
