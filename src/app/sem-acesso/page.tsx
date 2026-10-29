import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthScreen } from "@/features/auth/components/auth-screen";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { getCurrentMember } from "@/features/auth/data/get-current-member";
import { HOME_PATH } from "@/features/auth/lib/routes";

export const metadata: Metadata = { title: "Sem acesso" };

export default async function NoAccessPage() {
  const member = await getCurrentMember();
  if (!member) redirect("/entrar");
  if (member.role && member.isActive) redirect(HOME_PATH);

  return (
    <AuthScreen
      title={member.isActive ? "Acesso ainda não liberado" : "Acesso desativado"}
      subtitle={member.email}
    >
      <p className="text-[0.9375rem] text-muted">
        {member.isActive
          ? "Seu usuário existe, mas ainda não recebeu um perfil de acesso. Peça ao administrador para liberar."
          : "Seu acesso ao CRM foi desativado. Se isso for um engano, fale com o administrador."}
      </p>
      <SignOutButton className="mt-6 justify-center border border-line" />
    </AuthScreen>
  );
}
