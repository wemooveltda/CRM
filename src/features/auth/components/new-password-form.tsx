"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { createClient } from "@/lib/supabase/client";

import { authErrorMessage, logAuthError } from "../lib/auth-errors";
import { passwordProblem } from "../lib/validation";
import { HOME_PATH } from "../lib/routes";

export function NewPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const problem = passwordProblem(password);
  const mismatch = confirmation.length > 0 && confirmation !== password;
  const canSubmit = !problem && confirmation === password;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    let failure: unknown;
    try {
      ({ error: failure } = await createClient().auth.updateUser({ password }));
    } catch (thrown) {
      failure = thrown;
    }
    if (failure) {
      logAuthError("new-password", failure);
      setBusy(false);
      setError(authErrorMessage(failure, "new-password"));
      return;
    }
    router.replace(`${HOME_PATH}?senha=atualizada`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField
        id="nova-senha"
        label="Nova senha"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        onBlur={() => setTouched(true)}
        hint="Pelo menos 8 caracteres, com letras e números."
        error={touched && password.length > 0 ? problem : null}
      />
      <TextField
        id="confirmar-senha"
        label="Confirme a nova senha"
        type="password"
        autoComplete="new-password"
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
        error={mismatch ? "As senhas não coincidem." : null}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" className="w-full" busy={busy} busyLabel="Salvando..." disabled={!canSubmit}>
        Salvar senha
      </Button>
    </form>
  );
}
