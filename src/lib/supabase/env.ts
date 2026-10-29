type SupabaseEnvCheck =
  | { ok: true; url: string; key: string }
  | { ok: false; error: string };

/**
 * Valida a Project URL e a Publishable Key do Supabase.
 * Essas variáveis são NEXT_PUBLIC_* e vão para o navegador: chaves secretas
 * (sb_secret_... ou service_role) são recusadas aqui.
 */
export function checkSupabaseEnv(): SupabaseEnvCheck {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !key) {
    return {
      ok: false,
      error: "Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    };
  }

  // Projeto na nuvem (https://<id>.supabase.co) ou Supabase local do CLI.
  const cloudUrl = /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/;
  const localUrl = /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/;
  if (!cloudUrl.test(url) && !localUrl.test(url)) {
    return {
      ok: false,
      error: "NEXT_PUBLIC_SUPABASE_URL inválida. Use a Project URL no formato https://<id-do-projeto>.supabase.co",
    };
  }

  if (!key.startsWith("sb_publishable_")) {
    return {
      ok: false,
      error:
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY deve ser a Publishable Key (começa com sb_publishable_). Nunca use a Secret Key ou a service_role.",
    };
  }

  return { ok: true, url: url.replace(/\/$/, ""), key };
}

export function getSupabaseEnv() {
  const env = checkSupabaseEnv();
  if (!env.ok) {
    throw new Error(`Supabase não configurado: ${env.error}`);
  }
  return { url: env.url, key: env.key };
}

export const isSupabaseConfigured = checkSupabaseEnv().ok;
