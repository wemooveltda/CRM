import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/database";

export type UserListItem = {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: AppRole | null;
  isActive: boolean;
  deactivatedAt: string | null;
  createdAt: string;
};

/** Lista de usuários para o administrador (a RLS só devolve tudo para admin). */
export async function getUsers(): Promise<UserListItem[]> {
  const supabase = await createClient();
  const [profiles, roles] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, phone, is_active, deactivated_at, created_at")
      .order("full_name"),
    supabase.from("user_roles").select("user_id, role"),
  ]);
  if (profiles.error || roles.error) {
    throw new Error("Falha ao carregar os usuários.", { cause: profiles.error ?? roles.error });
  }

  const roleByUser = new Map(roles.data.map((row) => [row.user_id, row.role]));
  return profiles.data.map((profile) => ({
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    phone: profile.phone,
    role: roleByUser.get(profile.id) ?? null,
    isActive: profile.is_active,
    deactivatedAt: profile.deactivated_at,
    createdAt: profile.created_at,
  }));
}
