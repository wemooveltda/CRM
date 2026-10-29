import type { Metadata } from "next";

import { AuthScreen } from "@/features/auth/components/auth-screen";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function ForgotPasswordPage() {
  return (
    <AuthScreen title="Recuperar senha" subtitle="Enviaremos um link para você criar uma nova senha.">
      <ForgotPasswordForm />
    </AuthScreen>
  );
}
