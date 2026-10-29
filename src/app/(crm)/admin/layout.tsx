import { requireAdmin } from "@/features/auth/data/require-member";

/** Toda a área /admin exige administrador (a RLS repete a regra no banco). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return children;
}
