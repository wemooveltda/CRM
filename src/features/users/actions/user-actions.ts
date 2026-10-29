"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { getCurrentMember } from "@/features/auth/data/get-current-member";
import { dbErrorMessage, type ActionResult } from "@/lib/action-result";
import { checkSecretKey, createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { fieldErrors, inviteSchema, profileSchema, roleSchema, userIdSchema } from "../lib/schemas";

const USERS_PATH = "/admin/usuarios";
// Bloqueio por tempo indeterminado no Supabase Auth (100 anos).
const BAN_FOREVER = "876000h";

/** Toda ação confere o papel no servidor; o banco confere de novo (RLS e funções). */
async function requireAdminAction(): Promise<ActionResult | null> {
  const member = await getCurrentMember();
  if (!member || member.role !== "admin" || !member.isActive) {
    return { ok: false, message: "Apenas o administrador pode gerenciar usuários." };
  }
  return null;
}

async function siteUrl(): Promise<string | null> {
  const configured = process.env.SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  // Em produção o endereço precisa ser fixo: não confiamos no cabeçalho Host.
  if (process.env.NODE_ENV === "production") return null;
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  if (!host) return null;
  const protocol = list.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

export async function inviteUser(_previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const parsed = inviteSchema.safeParse({
    email: formData.get("email"),
    fullName: formData.get("fullName"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Confira os campos destacados.", fieldErrors: fieldErrors(parsed.error) };
  }

  const secret = checkSecretKey();
  if (!secret.ok) {
    return {
      ok: false,
      message: `Convites ainda não estão disponíveis: ${secret.error} Configure-a no servidor (veja o README).`,
    };
  }

  const base = await siteUrl();
  if (!base) return { ok: false, message: "Defina SITE_URL no servidor para gerar o link do convite." };

  const { data, error } = await createAdminClient().auth.admin.inviteUserByEmail(parsed.data.email, {
    data: { full_name: parsed.data.fullName },
    redirectTo: `${base}/auth/confirm?next=/nova-senha`,
  });
  if (error || !data.user) {
    console.error("[CRM usuários] convite falhou", { code: error?.code, status: error?.status });
    if (error?.code === "email_exists" || error?.code === "user_already_exists") {
      return { ok: false, message: "Já existe um usuário com este e-mail." };
    }
    if (error?.status === 429 || error?.code?.includes("rate_limit")) {
      return { ok: false, message: "Limite de envio de e-mails atingido. Tente mais tarde." };
    }
    return { ok: false, message: "Não foi possível enviar o convite. Tente de novo." };
  }

  // O papel é gravado com a sessão do administrador (a função confere is_admin()).
  const supabase = await createClient();
  const { error: roleError } = await supabase.rpc("admin_set_user_role", {
    target_user: data.user.id,
    new_role: parsed.data.role,
  });
  revalidatePath(USERS_PATH);
  if (roleError) {
    return {
      ok: false,
      message: `Convite enviado para ${parsed.data.email}, mas o perfil de acesso não foi gravado (${dbErrorMessage(roleError)}). Defina o perfil na lista abaixo.`,
    };
  }
  return { ok: true, message: `Convite enviado para ${parsed.data.email}.` };
}

export async function changeUserRole(userId: string, role: string): Promise<ActionResult> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const id = userIdSchema.safeParse(userId);
  const newRole = roleSchema.safeParse(role);
  if (!id.success || !newRole.success) return { ok: false, message: "Dados inválidos." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_role", { target_user: id.data, new_role: newRole.data });
  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(USERS_PATH);
  return { ok: true, message: "Perfil de acesso atualizado." };
}

export async function setUserActive(userId: string, active: boolean): Promise<ActionResult> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const id = userIdSchema.safeParse(userId);
  if (!id.success || typeof active !== "boolean") return { ok: false, message: "Dados inválidos." };

  // 1) Banco: desativado perde o acesso aos dados imediatamente (RLS).
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_active", { target_user: id.data, active });
  if (error) return { ok: false, message: dbErrorMessage(error) };
  revalidatePath(USERS_PATH);

  // 2) Auth: bloqueia (ou libera) o login. Depende da Secret Key no servidor.
  const done = active ? "Usuário reativado." : "Usuário desativado. O histórico comercial foi preservado.";
  const secret = checkSecretKey();
  if (!secret.ok) {
    return {
      ok: true,
      message: `${done} O acesso aos dados já foi ${active ? "liberado" : "bloqueado"}, mas o login não foi ${active ? "desbloqueado" : "bloqueado"} no Auth porque a SUPABASE_SECRET_KEY não está configurada.`,
    };
  }
  const { error: banError } = await createAdminClient().auth.admin.updateUserById(id.data, {
    ban_duration: active ? "none" : BAN_FOREVER,
  });
  if (banError) {
    console.error("[CRM usuários] bloqueio no Auth falhou", { code: banError.code, status: banError.status });
    return {
      ok: false,
      message: `${done} Porém o ${active ? "desbloqueio" : "bloqueio"} do login no Auth falhou; tente de novo.`,
    };
  }
  return { ok: true, message: done };
}

export async function updateUserProfile(_previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const id = userIdSchema.safeParse(formData.get("userId"));
  const parsed = profileSchema.safeParse({ fullName: formData.get("fullName"), phone: formData.get("phone") ?? "" });
  if (!id.success) return { ok: false, message: "Usuário inválido." };
  if (!parsed.success) {
    return { ok: false, message: "Confira os campos destacados.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_profile", {
    target_user: id.data,
    new_full_name: parsed.data.fullName,
    new_phone: parsed.data.phone,
  });
  if (error) return { ok: false, message: dbErrorMessage(error) };

  revalidatePath(USERS_PATH);
  return { ok: true, message: "Dados salvos." };
}
