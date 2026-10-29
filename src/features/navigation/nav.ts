import type { AppRole } from "@/types/database";

export type NavIcon = "overview" | "profile" | "users";

export type NavItem = { href: string; label: string; icon: NavIcon };
export type NavSection = { title: string; items: NavItem[] };

/**
 * Menu por perfil. Contém somente telas já implementadas: cada fase
 * acrescenta as suas (funil, leads, tarefas, marketing, financeiro...).
 * Esconder um item não é segurança: as páginas e o banco checam o papel.
 */
const COMMERCIAL: NavSection = {
  title: "Comercial",
  items: [
    { href: "/visao-geral", label: "Visão geral", icon: "overview" },
    { href: "/perfil", label: "Perfil", icon: "profile" },
  ],
};

const ADMIN: NavSection = {
  title: "Administração",
  items: [{ href: "/admin/usuarios", label: "Usuários e vendedores", icon: "users" }],
};

export function navigationFor(role: AppRole): NavSection[] {
  return role === "admin" ? [COMMERCIAL, ADMIN] : [COMMERCIAL];
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
