"use server";

import { redirect } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

/** Encerra a sessão no Supabase (revoga o refresh token) e limpa os cookies. */
export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("[CRM auth] logout falhou", { code: error.code, status: error.status });
      redirect("/entrar?erro=logout");
    }
  }
  redirect("/entrar");
}
