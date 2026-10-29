import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthScreen } from "@/features/auth/components/auth-screen";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import { getCurrentMember } from "@/features/auth/data/get-current-member";

export const metadata: Metadata = { title: "Nova senha" };

/** Chega-se aqui pelo link do convite/recuperação (já com sessão) ou pelo perfil. */
export default async function NewPasswordPage() {
  const member = await getCurrentMember();
  if (!member) redirect("/entrar?erro=link");

  return (
    <AuthScreen title="Definir senha" subtitle={member.email}>
      <NewPasswordForm />
      {member.role && member.isActive && (
        <Link href="/perfil" className="mt-4 block text-center text-sm font-medium text-muted hover:text-ink">
          Voltar ao perfil
        </Link>
      )}
    </AuthScreen>
  );
}
