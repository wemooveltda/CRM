import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { isPublicPath } from "@/features/auth/lib/routes";
import type { Database } from "@/types/database";

import { getSupabaseEnv, isSupabaseConfigured } from "./env";

/**
 * Renova a sessão do Supabase a cada requisição e manda para o login quem
 * acessa uma área interna sem sessão. É só uma checagem otimista: a
 * autorização real é feita no servidor (layouts e ações) e no banco (RLS).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { pathname, search } = request.nextUrl;

  if (!isSupabaseConfigured) {
    if (isPublicPath(pathname)) return response;
    return NextResponse.redirect(new URL("/entrar", request.url));
  }

  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Não coloque código entre createServerClient e getClaims():
  // é essa chamada que valida e renova o token.
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims && !isPublicPath(pathname)) {
    const login = new URL("/entrar", request.url);
    if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
    const redirect = NextResponse.redirect(login);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return response;
}
