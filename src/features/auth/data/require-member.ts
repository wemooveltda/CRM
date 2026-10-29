import "server-only";

import { redirect } from "next/navigation";

import { getCurrentMember, type CurrentMember } from "./get-current-member";

export type ActiveMember = CurrentMember & { role: NonNullable<CurrentMember["role"]> };

/** Exige sessão e papel ativo; senão, manda para o login ou para "sem acesso". */
export async function requireMember(): Promise<ActiveMember> {
  const member = await getCurrentMember();
  if (!member) redirect("/entrar");
  if (!member.role || !member.isActive) redirect("/sem-acesso");
  return member as ActiveMember;
}

/** Exige administrador. A RLS do banco aplica a mesma regra aos dados. */
export async function requireAdmin(): Promise<ActiveMember> {
  const member = await requireMember();
  if (member.role !== "admin") redirect("/visao-geral");
  return member;
}
