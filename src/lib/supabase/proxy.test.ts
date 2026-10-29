import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ claims: null as null | Record<string, unknown> }));

vi.mock("./env", () => ({
  isSupabaseConfigured: true,
  getSupabaseEnv: () => ({ url: "https://exemplo.supabase.co", key: "sb_publishable_x" }),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims: async () => ({ data: mocks.claims ? { claims: mocks.claims } : null }) } }),
}));

import { updateSession } from "./proxy";

const request = (path: string) => new NextRequest(new URL(path, "https://crm.exemplo.com"));

beforeEach(() => {
  mocks.claims = null;
});

describe("updateSession", () => {
  it("sem sessão, manda as áreas internas para o login guardando o destino", async () => {
    const response = await updateSession(request("/admin/usuarios?x=1"));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/entrar");
    expect(location.searchParams.get("next")).toBe("/admin/usuarios?x=1");
  });

  it("sem sessão, deixa abrir as páginas públicas", async () => {
    for (const path of ["/entrar", "/recuperar-senha", "/auth/confirm?token_hash=x&type=invite"]) {
      const response = await updateSession(request(path));
      expect(response.headers.get("location")).toBeNull();
    }
  });

  it("com sessão, segue para a página (a autorização final é no servidor e na RLS)", async () => {
    mocks.claims = { sub: "11111111-1111-1111-1111-111111111111" };
    const response = await updateSession(request("/visao-geral"));
    expect(response.headers.get("location")).toBeNull();
  });
});
