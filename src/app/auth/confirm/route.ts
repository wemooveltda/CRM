import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";

import { safeNextPath } from "@/features/auth/lib/next-path";
import { HOME_PATH } from "@/features/auth/lib/routes";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["invite", "recovery", "magiclink", "email_change", "email", "signup"];

/**
 * Destino dos links enviados por e-mail (convite e recuperação de senha).
 * Aceita os dois formatos do Supabase:
 *   ?token_hash=...&type=...  (template recomendado; funciona em qualquer navegador)
 *   ?code=...                 (fluxo PKCE; precisa abrir no mesmo navegador)
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNextPath(params.get("next"), HOME_PATH);
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code");

  if (!isSupabaseConfigured) redirect("/entrar");

  const supabase = await createClient();
  let ok = false;

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  redirect(ok ? next : "/entrar?erro=link");
}
