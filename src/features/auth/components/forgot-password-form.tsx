"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { createClient } from "@/lib/supabase/client";

import { authErrorMessage, logAuthError } from "../lib/auth-errors";
import { isValidEmail } from "../lib/validation";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isValidEmail(email) || busy) return;
    setBusy(true);
    setError(null);
    let failure: unknown;
    try {
      ({ error: failure } = await createClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/confirm?next=/nova-senha`,
      }));
    } catch (thrown) {
      failure = thrown;
    }
    setBusy(false);
    if (failure) {
      logAuthError("recover", failure);
      setError(authErrorMessage(failure, "recover"));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="space-y-4">
        <Notice tone="success">
          Se houver um acesso com este e-mail, você receberá um link para criar uma nova senha.
        </Notice>
        <Link href="/entrar" className="block text-center text-sm font-medium text-muted hover:text-ink">
          Voltar para o login
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField
        id="recuperar-email"
        label="E-mail"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" className="w-full" busy={busy} busyLabel="Enviando..." disabled={!isValidEmail(email)}>
        Enviar link
      </Button>
      <Link href="/entrar" className="block text-center text-sm font-medium text-muted hover:text-ink">
        Voltar para o login
      </Link>
    </form>
  );
}
