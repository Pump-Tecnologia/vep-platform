import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Áreas logadas: renova a sessão do Supabase e manda quem está deslogado pro login. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();

  // Deslogado numa página: vai pro login e volta pra onde estava (ex.: link de notificação)
  const { pathname, search } = request.nextUrl;
  const loginDeTeste = process.env.NODE_ENV !== "production" && process.env.DEV_AUTH_PESSOA_ID;
  if (!data.user && !loginDeTeste && !pathname.startsWith("/api/") && pathname !== "/entrar") {
    const login = new URL("/login", request.url);
    login.searchParams.set("volta", pathname + search);
    const ida = NextResponse.redirect(login);
    response.cookies.getAll().forEach((c) => ida.cookies.set(c));
    return ida;
  }
  return response;
}

export const config = {
  matcher: ["/painel/:path*", "/app/:path*", "/entrar", "/api/painel/:path*", "/api/push/:path*"],
};
