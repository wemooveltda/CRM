"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import type { ActionResult } from "@/lib/action-result";

import { updateOwnProfile } from "../actions/update-own-profile";

type Props = { email: string; fullName: string; phone: string | null; roleLabel: string };

export function ProfileForm({ email, fullName, phone, roleLabel }: Props) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(updateOwnProfile, null);
  const errors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <form action={action} className="max-w-lg space-y-4">
      <TextField id="perfil-email" label="E-mail" value={email} disabled readOnly hint="Alterado somente pelo administrador." />
      <TextField id="perfil-papel" label="Perfil de acesso" value={roleLabel} disabled readOnly />
      <TextField
        id="perfil-nome"
        name="fullName"
        label="Nome completo"
        defaultValue={fullName}
        autoComplete="name"
        required
        error={errors?.fullName}
      />
      <TextField
        id="perfil-telefone"
        name="phone"
        label="Telefone"
        type="tel"
        defaultValue={phone ?? ""}
        autoComplete="tel"
        error={errors?.phone}
      />
      {state && <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>}
      <Button type="submit" busy={pending} busyLabel="Salvando...">
        Salvar
      </Button>
    </form>
  );
}
