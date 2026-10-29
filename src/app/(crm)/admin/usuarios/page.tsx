import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { Notice } from "@/components/ui/notice";
import { requireAdmin } from "@/features/auth/data/require-member";
import { InviteUserForm } from "@/features/users/components/invite-user-form";
import { UsersTable } from "@/features/users/components/users-table";
import { getUsers, type UserListItem } from "@/features/users/data/get-users";
import { checkSecretKey } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Usuários e vendedores" };

export default async function UsersPage() {
  const admin = await requireAdmin();

  let users: UserListItem[] | null = null;
  try {
    users = await getUsers();
  } catch (error) {
    console.error("[CRM] usuários", error);
  }

  const active = users?.filter((user) => user.isActive) ?? [];
  const sellers = active.filter((user) => user.role === "seller").length;

  return (
    <>
      <PageHeader
        title="Usuários e vendedores"
        description={users ? `${sellers} vendedor(es) ativo(s) · ${users.length} usuário(s) no total` : undefined}
      />
      <div className="space-y-8">
        <InviteUserForm invitesEnabled={checkSecretKey().ok} />
        <section aria-labelledby="lista-titulo">
          <h2 id="lista-titulo" className="mb-1 text-base font-semibold">
            Usuários
          </h2>
          {users ? (
            <UsersTable users={users} currentUserId={admin.id} />
          ) : (
            <Notice tone="error">Não foi possível carregar os usuários. Atualize a página.</Notice>
          )}
        </section>
      </div>
    </>
  );
}
