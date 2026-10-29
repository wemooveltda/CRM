import { describe, expect, it } from "vitest";

import { fieldErrors, inviteSchema, profileSchema } from "./schemas";

describe("inviteSchema", () => {
  it("normaliza o e-mail e aceita os perfis existentes", () => {
    const parsed = inviteSchema.parse({ email: " Ana@WeMoove.com.br ", fullName: " Ana Lima ", role: "seller" });
    expect(parsed).toEqual({ email: "ana@wemoove.com.br", fullName: "Ana Lima", role: "seller" });
  });

  it("recusa perfil inexistente (ex.: tentativa de criar papel novo)", () => {
    const result = inviteSchema.safeParse({ email: "a@b.com", fullName: "Ana Lima", role: "superadmin" });
    expect(result.success).toBe(false);
    if (!result.success) expect(fieldErrors(result.error).role).toBe("Escolha um perfil válido.");
  });

  it("aponta e-mail e nome inválidos", () => {
    const result = inviteSchema.safeParse({ email: "x", fullName: "A", role: "seller" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      expect(errors.email).toBeDefined();
      expect(errors.fullName).toBeDefined();
    }
  });
});

describe("profileSchema", () => {
  it("telefone vazio vira null", () => {
    expect(profileSchema.parse({ fullName: "Ana Lima", phone: "  " }).phone).toBeNull();
  });

  it("recusa telefone com letras", () => {
    expect(profileSchema.safeParse({ fullName: "Ana Lima", phone: "abc" }).success).toBe(false);
  });
});
