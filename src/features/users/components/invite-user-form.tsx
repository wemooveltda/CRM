"use client";

import { useActionState, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/features/auth/lib/permissions";
import type { ActionResult } from "@/lib/action-result";

import { inviteUser } from "../actions/user-actions";

export function InviteUserForm({ invitesEnabled }: { invitesEnabled: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(inviteUser, null);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="rounded-xl border border-line p-4 sm:p-5">
      <h2 className="text-base font-semibold">Convidar usuário</h2>
      <p className="mt-1 text-sm text-muted">
        A pessoa recebe um e-mail para definir a própria senha. Nenhuma senha é criada pelo administrador.
      </p>
      {!invitesEnabled && (
        <Notice tone="info" className="mt-4">
          Convites desativados: configure a SUPABASE_SECRET_KEY no servidor (veja o README).
        </Notice>
      )}
      <fieldset disabled={!invitesEnabled || pending} className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_12rem_auto] sm:items-start">
        <TextField id="convite-nome" name="fullName" label="Nome completo" autoComplete="off" error={errors?.fullName} />
        <TextField
          id="convite-email"
          name="email"
          label="E-mail"
          type="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          error={errors?.email}
        />
        <SelectField
          id="convite-perfil"
          name="role"
          label="Perfil"
          defaultValue="seller"
          options={ASSIGNABLE_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }))}
          error={errors?.role}
        />
        <Button type="submit" className="sm:mt-[1.625rem]" busy={pending} busyLabel="Enviando...">
          Enviar convite
        </Button>
      </fieldset>
      {state && (
        <Notice tone={state.ok ? "success" : "error"} className="mt-4">
          {state.message}
        </Notice>
      )}
    </form>
  );
}
