import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { getSupabaseEnv } from "./env";

/**
 * Valida a Secret Key do Supabase (somente servidor).
 * Ela ignora a RLS: use apenas em ações já autorizadas (ex.: convite feito
 * por um administrador verificado) e nunca devolva o cliente ao navegador.
 */
export function checkSecretKey(): { ok: true; key: string } | { ok: false; error: string } {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!key) {
    return { ok: false, error: "SUPABASE_SECRET_KEY não está configurada no servidor." };
  }
  if (key.startsWith("sb_publishable_")) {
    return { ok: false, error: "SUPABASE_SECRET_KEY recebeu a Publishable Key; use a Secret Key (sb_secret_...)." };
  }
  return { ok: true, key };
}

export function createAdminClient() {
  const secret = checkSecretKey();
  if (!secret.ok) {
    throw new Error(secret.error);
  }
  const { url } = getSupabaseEnv();
  return createClient<Database>(url, secret.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
