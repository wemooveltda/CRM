"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { createClient } from "@/lib/supabase/client";

import { authErrorMessage, logAuthError } from "../lib/auth-errors";
import { isValidEmail } from "../lib/validation";

export function LoginForm({ next, initialError }: { next: string; initialError?: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  const canSubmit = isValidEmail(email) && password.length > 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    let failure: unknown;
    try {
      ({ error: failure } = await createClient().auth.signInWithPassword({ email: email.trim(), password }));
    } catch (thrown) {
      failure = thrown;
    }
    if (failure) {
      logAuthError("login", failure);
      setBusy(false);
      setError(authErrorMessage(failure, "login"));
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField
        id="login-email"
        label="E-mail"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <TextField
        id="login-senha"
        label="Senha"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" className="w-full" busy={busy} busyLabel="Entrando..." disabled={!canSubmit}>
        Entrar
      </Button>
      <p className="text-center">
        <Link href="/recuperar-senha" className="text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
          Esqueci minha senha
        </Link>
      </p>
    </form>
  );
}
