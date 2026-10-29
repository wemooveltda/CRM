import { z } from "zod";

import { emailSchema } from "@/features/auth/lib/validation";

export const roleSchema = z.enum(["admin", "seller"], { error: "Escolha um perfil válido." });

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Informe o nome completo.")
  .max(120, "Use no máximo 120 caracteres.");

export const phoneSchema = z
  .string()
  .trim()
  .max(30, "Telefone muito longo.")
  .regex(/^[0-9+()\-\s]*$/, "Use apenas números, espaços, parênteses, + e -.")
  .transform((value) => (value === "" ? null : value));

export const inviteSchema = z.object({
  email: emailSchema,
  fullName: fullNameSchema,
  role: roleSchema,
});

export const profileSchema = z.object({
  fullName: fullNameSchema,
  phone: phoneSchema,
});

// Formato aceito pelo tipo uuid do PostgreSQL (z.uuid() exige as versões da RFC).
export const userIdSchema = z.guid("Usuário inválido.");

/** Primeiro erro de cada campo, no formato usado pelos formulários. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    result[key] ??= issue.message;
  }
  return result;
}
