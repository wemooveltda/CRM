"use client";

import { useActionState, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/features/auth/lib/permissions";
import type { ActionResult } from "@/lib/action-result";

import { changeUserRole, setUserActive, updateUserProfile } from "../actions/user-actions";
import type { UserListItem } from "../data/get-users";

function EditUserForm({ user, onDone }: { user: UserListItem; onDone: () => void }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (previous, formData) => {
    const result = await updateUserProfile(previous, formData);
    if (result.ok) onDone();
    return result;
  }, null);
  const errors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <form action={action} className="mt-3 grid gap-3 rounded-lg bg-canvas p-3 sm:grid-cols-[1fr_12rem_auto_auto] sm:items-start">
      <input type="hidden" name="userId" value={user.id} />
      <TextField id={`nome-${user.id}`} name="fullName" label="Nome" defaultValue={user.fullName} error={errors?.fullName} />
      <TextField id={`tel-${user.id}`} name="phone" label="Telefone" type="tel" defaultValue={user.phone ?? ""} error={errors?.phone} />
      <Button type="submit" size="md" className="sm:mt-[1.625rem]" busy={pending} busyLabel="Salvando...">
        Salvar
      </Button>
      <Button type="button" variant="ghost" className="sm:mt-[1.625rem]" onClick={onDone} disabled={pending}>
        Cancelar
      </Button>
      {state && !state.ok && (
        <Notice tone="error" className="sm:col-span-4">
          {state.message}
        </Notice>
      )}
    </form>
  );
}

function UserRow({ user, isSelf }: { user: UserListItem; isSelf: boolean }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [confirmingDeactivation, setConfirmingDeactivation] = useState(false);
  const [editing, setEditing] = useState(false);

  const run = (operation: () => Promise<ActionResult>) =>
    startTransition(async () => {
      setResult(null);
      try {
        setResult(await operation());
      } catch {
        setResult({ ok: false, message: "Sem resposta do servidor. Verifique a conexão e tente de novo." });
      }
      setConfirmingDeactivation(false);
    });

  return (
    <li className="py-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            <span className="truncate">{user.fullName || "Sem nome"}</span>
            {isSelf && <Badge tone="muted">Você</Badge>}
            {!user.isActive && <Badge tone="muted">Desativado</Badge>}
            {!user.role && user.isActive && <Badge tone="brand">Sem perfil</Badge>}
          </p>
          <p className="truncate text-sm text-muted">
            {user.email}
            {user.phone ? ` · ${user.phone}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`perfil-${user.id}`}>
            Perfil de {user.fullName || user.email}
          </label>
          <select
            id={`perfil-${user.id}`}
            className="h-9 rounded-lg border border-line bg-surface px-2 text-sm disabled:opacity-50"
            value={user.role ?? ""}
            disabled={pending || !user.isActive}
            onChange={(event) => {
              const role = event.target.value;
              run(() => changeUserRole(user.id, role));
            }}
          >
            {!user.role && (
              <option value="" disabled>
                Definir perfil
              </option>
            )}
            {ASSIGNABLE_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>

          <Button size="sm" variant="secondary" onClick={() => setEditing((value) => !value)} disabled={pending}>
            Editar
          </Button>

          {user.isActive ? (
            !isSelf &&
            (confirmingDeactivation ? (
              <>
                <Button size="sm" variant="danger" busy={pending} onClick={() => run(() => setUserActive(user.id, false))}>
                  Confirmar desativação
                </Button>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirmingDeactivation(false)}>
                  Cancelar
                </Button>
              </>
            ) : (
              <Button size="sm" variant="danger" disabled={pending} onClick={() => setConfirmingDeactivation(true)}>
                Desativar
              </Button>
            ))
          ) : (
            <Button size="sm" variant="secondary" busy={pending} onClick={() => run(() => setUserActive(user.id, true))}>
              Reativar
            </Button>
          )}
        </div>
      </div>

      {confirmingDeactivation && (
        <p className="mt-2 text-sm text-muted">
          A pessoa perde o acesso e deixa de receber leads. Os leads e o histórico dela são mantidos.
        </p>
      )}
      {editing && <EditUserForm user={user} onDone={() => setEditing(false)} />}
      {result && (
        <Notice tone={result.ok ? "success" : "error"} className="mt-3">
          {result.message}
        </Notice>
      )}
    </li>
  );
}

export function UsersTable({ users, currentUserId }: { users: UserListItem[]; currentUserId: string }) {
  if (users.length === 0) {
    return <p className="text-sm text-muted">Nenhum usuário cadastrado.</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {users.map((user) => (
        <UserRow key={user.id} user={user} isSelf={user.id === currentUserId} />
      ))}
    </ul>
  );
}
