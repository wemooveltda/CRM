/** Páginas acessíveis sem sessão. Todo o resto exige login. */
const PUBLIC_PATHS = ["/entrar", "/recuperar-senha", "/auth/confirm"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Página inicial depois do login. */
export const HOME_PATH = "/visao-geral";
