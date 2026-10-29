import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Informe um e-mail válido.").max(320));

export function isValidEmail(value: string): boolean {
  return emailSchema.safeParse(value).success;
}

/** Mesma regra exigida no Supabase Auth (configure o mínimo de 8 caracteres lá também). */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use pelo menos 8 caracteres.";
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return "Use letras e números.";
  return null;
}
