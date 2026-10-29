import { afterEach, describe, expect, it, vi } from "vitest";

import { checkSupabaseEnv } from "./env";

afterEach(() => vi.unstubAllEnvs());

function check(url: string, key = "sb_publishable_abc") {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", key);
  return checkSupabaseEnv();
}

describe("checkSupabaseEnv", () => {
  it("aceita o projeto na nuvem e o Supabase local", () => {
    expect(check("https://abcdefghijklmnop.supabase.co").ok).toBe(true);
    expect(check("http://127.0.0.1:54321").ok).toBe(true);
  });

  it("recusa variáveis ausentes e endereços desconhecidos", () => {
    expect(check("", "").ok).toBe(false);
    expect(check("http://abcdefghijklmnop.supabase.co").ok).toBe(false);
    expect(check("https://site-qualquer.com").ok).toBe(false);
  });

  it("recusa chave secreta ou service_role nas variáveis públicas", () => {
    expect(check("https://abcdefghijklmnop.supabase.co", "sb_secret_abc").ok).toBe(false);
    expect(check("https://abcdefghijklmnop.supabase.co", "eyJhbGciOiJIUzI1NiJ9.service_role").ok).toBe(false);
  });
});
