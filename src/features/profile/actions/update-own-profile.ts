"use server";

import { revalidatePath } from "next/cache";

import { getCurrentMember } from "@/features/auth/data/get-current-member";
import { fieldErrors, profileSchema } from "@/features/users/lib/schemas";
import { dbErrorMessage, type ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";

export async function updateOwnProfile(_previous: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const member = await getCurrentMember();
  if (!member || !member.role || !member.isActive) {
    return { ok: false, message: "Sua sessão expirou. Entre novamente." };
  }

  const parsed = profileSchema.safeParse({ fullName: formData.get("fullName"), phone: formData.get("phone") ?? "" });
  if (!parsed.success) {
    return { ok: false, message: "Confira os campos destacados.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone })
    .eq("id", member.id)
    .select("id");

  if (error) return { ok: false, message: dbErrorMessage(error) };
  // Sem linha devolvida = a RLS não permitiu; não fingimos que salvou.
  if (!data?.length) return { ok: false, message: "Não foi possível salvar o perfil." };

  revalidatePath("/", "layout");
  return { ok: true, message: "Perfil salvo." };
}
