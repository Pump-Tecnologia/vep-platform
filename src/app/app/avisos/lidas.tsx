"use client";

import { useEffect } from "react";
import { marcarLidas } from "@/modulos/app/acoes";

export function MarcarLidas() {
  useEffect(() => { marcarLidas().catch(() => {}); }, []);
  return null;
}
