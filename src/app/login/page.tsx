import { PRODUTO } from "@/lib/produto";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-4xl font-bold tracking-tight">{PRODUTO.nome}</h1>
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
