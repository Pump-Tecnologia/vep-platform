"use client";

import { Acao } from "./acao";

export const Imprimir = ({ rotulo = "Imprimir" }: { rotulo?: string }) => <Acao type="button" onClick={() => window.print()} icone="imprimir" rotulo={rotulo} tom="suave" />;
