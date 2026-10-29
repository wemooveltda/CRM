import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ member: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));
vi.mock("./get-current-member", () => ({ getCurrentMember: async () => mocks.member }));

import { requireAdmin, requireMember } from "./require-member";

const base = { id: "u", email: "u@x.com", fullName: "U", phone: null };

beforeEach(() => {
  mocks.member = null;
});

describe("requireMember / requireAdmin", () => {
  it("sem sessão vai para o login", async () => {
    await expect(requireMember()).rejects.toThrow("REDIRECT:/entrar");
  });

  it("sem papel ou desativado vai para 'sem acesso'", async () => {
    mocks.member = { ...base, role: null, isActive: true };
    await expect(requireMember()).rejects.toThrow("REDIRECT:/sem-acesso");
    mocks.member = { ...base, role: "seller", isActive: false };
    await expect(requireMember()).rejects.toThrow("REDIRECT:/sem-acesso");
  });

  it("vendedor não entra na área administrativa", async () => {
    mocks.member = { ...base, role: "seller", isActive: true };
    await expect(requireMember()).resolves.toMatchObject({ role: "seller" });
    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/visao-geral");
  });

  it("administrador ativo entra", async () => {
    mocks.member = { ...base, role: "admin", isActive: true };
    await expect(requireAdmin()).resolves.toMatchObject({ role: "admin" });
  });
});
