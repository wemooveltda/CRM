import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Notice } from "@/components/ui/notice";
import { AuthScreen } from "@/features/auth/components/auth-screen";
import { LoginForm } from "@/features/auth/components/login-form";
import { getCurrentMember } from "@/features/auth/data/get-current-member";
import { linkErrorMessage } from "@/features/auth/lib/auth-errors";
import { safeNextPath } from "@/features/auth/lib/next-path";
import { HOME_PATH } from "@/features/auth/lib/routes";
import { checkSupabaseEnv } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/entrar">) {
  const params = await searchParams;
  const next = safeNextPath(params.next, HOME_PATH);
  const env = checkSupabaseEnv();

  if (!env.ok) {
    return (
      <AuthScreen title="Configuração pendente" subtitle="O CRM ainda não está conectado ao banco de dados.">
        <Notice tone="error">{env.error}</Notice>
        <p className="mt-4 text-sm text-muted">
          Configure as variáveis de ambiente do Supabase (veja o README) e publique novamente.
        </p>
      </AuthScreen>
    );
  }

  if (await getCurrentMember()) redirect(next);

  return (
    <AuthScreen title="Entrar" subtitle="Acesse com o e-mail cadastrado pelo administrador.">
      <LoginForm next={next} initialError={linkErrorMessage(params.erro)} />
    </AuthScreen>
  );
}
