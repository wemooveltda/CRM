import type { AppRole } from "@/types/database";

/** Rótulos dos papéis exibidos na interface. */
export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador master",
  seller: "Vendedor",
};

export const ASSIGNABLE_ROLES: AppRole[] = ["seller", "admin"];

export function isAdminRole(role: AppRole | null | undefined): role is "admin" {
  return role === "admin";
}
