import "server-only";

import { connection } from "next/server";
import { cache } from "react";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/database";

export type CurrentMember = {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  /** null quando o usuário ainda não recebeu papel ou foi desativado. */
  role: AppRole | null;
  isActive: boolean;
};

/**
 * Usuário desta requisição, validado no servidor do Supabase (getUser), com
 * perfil e papel lidos do banco (sob RLS). null se não houver sessão.
 * Memorizado por requisição: layouts e páginas podem chamar à vontade.
 */
export const getCurrentMember = cache(async (): Promise<CurrentMember | null> => {
  // Sempre por requisição: páginas que dependem do usuário nunca são
  // pré-renderizadas no build (nem quando o Supabase ainda não está configurado).
  await connection();
  if (!isSupabaseConfigured) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile, error: profileError }, { data: role, error: roleError }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, phone, is_active").eq("id", user.id).maybeSingle(),
    supabase.rpc("current_app_role"),
  ]);

  if (profileError || roleError) {
    throw new Error("Não foi possível carregar o perfil do usuário.", { cause: profileError ?? roleError });
  }
  if (!profile) return null;

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    phone: profile.phone,
    role: role ?? null,
    isActive: profile.is_active,
  };
});
