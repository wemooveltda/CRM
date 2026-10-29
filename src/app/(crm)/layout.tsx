import { AppShell } from "@/components/shell/app-shell";
import { requireMember } from "@/features/auth/data/require-member";
import { ROLE_LABELS } from "@/features/auth/lib/permissions";
import { navigationFor } from "@/features/navigation/nav";

export default async function CrmLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();

  return (
    <AppShell
      sections={navigationFor(member.role)}
      user={{ name: member.fullName, email: member.email, roleLabel: ROLE_LABELS[member.role] }}
    >
      {children}
    </AppShell>
  );
}
