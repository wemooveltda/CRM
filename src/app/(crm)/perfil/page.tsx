import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shell/page-header";
import { buttonClasses } from "@/components/ui/button";
import { requireMember } from "@/features/auth/data/require-member";
import { ROLE_LABELS } from "@/features/auth/lib/permissions";
import { ProfileForm } from "@/features/profile/components/profile-form";

export const metadata: Metadata = { title: "Perfil" };

export default async function ProfilePage() {
  const member = await requireMember();

  return (
    <>
      <PageHeader title="Perfil" description="Seus dados de contato no CRM." />
      <ProfileForm
        email={member.email}
        fullName={member.fullName}
        phone={member.phone}
        roleLabel={ROLE_LABELS[member.role]}
      />
      <div className="mt-10 max-w-lg border-t border-line pt-6">
        <h2 className="text-base font-semibold">Senha</h2>
        <p className="mt-1 text-sm text-muted">Defina uma nova senha de acesso.</p>
        <Link href="/nova-senha" className={buttonClasses({ variant: "secondary", className: "mt-4" })}>
          Alterar senha
        </Link>
      </div>
    </>
  );
}
