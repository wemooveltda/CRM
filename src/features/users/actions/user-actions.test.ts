import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  member: null as null | { id: string; role: "admin" | "seller" | null; isActive: boolean },
  rpc: vi.fn(),
  invite: vi.fn(),
  updateUserById: vi.fn(),
  secret: { ok: true } as { ok: true; key?: string } | { ok: false; error: string },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("@/features/auth/data/get-current-member", () => ({ getCurrentMember: async () => mocks.member }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/supabase/admin", () => ({
  checkSecretKey: () => mocks.secret,
  createAdminClient: () => ({
    auth: { admin: { inviteUserByEmail: mocks.invite, updateUserById: mocks.updateUserById } },
  }),
}));

import { changeUserRole, inviteUser, setUserActive, updateUserProfile } from "./user-actions";

const USER_ID = "11111111-1111-1111-1111-111111111111";
const ADMIN = { id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", role: "admin" as const, isActive: true };

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.member = ADMIN;
  mocks.secret = { ok: true, key: "sb_secret_x" };
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.invite.mockResolvedValue({ data: { user: { id: USER_ID } }, error: null });
  mocks.updateUserById.mockResolvedValue({ data: {}, error: null });
});

describe("ações de usuários: autorização", () => {
  it.each([
    ["vendedor", { id: USER_ID, role: "seller" as const, isActive: true }],
    ["administrador desativado", { ...ADMIN, isActive: false }],
    ["sem sessão", null],
  ])("recusa %s sem tocar no banco nem no Auth", async (_label, member) => {
    mocks.member = member;
    const results = await Promise.all([
      inviteUser(null, form({ email: "a@b.com", fullName: "Ana Lima", role: "admin" })),
      changeUserRole(USER_ID, "admin"),
      setUserActive(USER_ID, false),
      updateUserProfile(null, form({ userId: USER_ID, fullName: "Ana Lima", phone: "" })),
    ]);
    results.forEach((result) => expect(result).toMatchObject({ ok: false, message: expect.stringMatching(/administrador/) }));
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.invite).not.toHaveBeenCalled();
    expect(mocks.updateUserById).not.toHaveBeenCalled();
  });

  it("recusa papel inexistente e id inválido", async () => {
    expect((await changeUserRole(USER_ID, "superadmin")).ok).toBe(false);
    expect((await changeUserRole("../outro", "seller")).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("convite", () => {
  it("convida pelo Auth e grava o papel com a sessão do administrador", async () => {
    const result = await inviteUser(null, form({ email: " Ana@WeMoove.com.br ", fullName: "Ana Lima", role: "seller" }));
    expect(result).toEqual({ ok: true, message: "Convite enviado para ana@wemoove.com.br." });
    expect(mocks.invite).toHaveBeenCalledWith("ana@wemoove.com.br", {
      data: { full_name: "Ana Lima" },
      redirectTo: "http://localhost:3000/auth/confirm?next=/nova-senha",
    });
    expect(mocks.rpc).toHaveBeenCalledWith("admin_set_user_role", { target_user: USER_ID, new_role: "seller" });
  });

  it("sem a Secret Key, informa o que falta e não finge que enviou", async () => {
    mocks.secret = { ok: false, error: "SUPABASE_SECRET_KEY não está configurada no servidor." };
    const result = await inviteUser(null, form({ email: "a@b.com", fullName: "Ana Lima", role: "seller" }));
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/SUPABASE_SECRET_KEY/);
    expect(mocks.invite).not.toHaveBeenCalled();
  });

  it("e-mail já cadastrado", async () => {
    mocks.invite.mockResolvedValue({ data: { user: null }, error: { code: "email_exists", status: 422 } });
    const result = await inviteUser(null, form({ email: "a@b.com", fullName: "Ana Lima", role: "seller" }));
    expect(result).toEqual({ ok: false, message: "Já existe um usuário com este e-mail." });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("avisa quando o convite saiu mas o papel não foi gravado", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Apenas o administrador pode alterar papéis." } });
    const result = await inviteUser(null, form({ email: "a@b.com", fullName: "Ana Lima", role: "seller" }));
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/perfil de acesso não foi gravado/);
  });

  it("campos inválidos voltam com o erro de cada campo", async () => {
    const result = await inviteUser(null, form({ email: "x", fullName: "", role: "seller" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors ?? {})).toEqual(expect.arrayContaining(["email", "fullName"]));
  });
});

describe("desativação", () => {
  it("desativa no banco e bloqueia o login no Auth", async () => {
    const result = await setUserActive(USER_ID, false);
    expect(result.ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("admin_set_user_active", { target_user: USER_ID, active: false });
    expect(mocks.updateUserById).toHaveBeenCalledWith(USER_ID, { ban_duration: "876000h" });
  });

  it("reativar remove o bloqueio", async () => {
    await setUserActive(USER_ID, true);
    expect(mocks.updateUserById).toHaveBeenCalledWith(USER_ID, { ban_duration: "none" });
  });

  it("mostra a regra do banco quando ela impede a operação", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "Você não pode desativar a própria conta." } });
    const result = await setUserActive(USER_ID, false);
    expect(result).toEqual({ ok: false, message: "Você não pode desativar a própria conta." });
    expect(mocks.updateUserById).not.toHaveBeenCalled();
  });

  it("sem a Secret Key, diz exatamente o que foi e o que não foi feito", async () => {
    mocks.secret = { ok: false, error: "SUPABASE_SECRET_KEY não está configurada no servidor." };
    const result = await setUserActive(USER_ID, false);
    expect(result.ok).toBe(true);
    expect(result.message).toMatch(/acesso aos dados já foi bloqueado/);
    expect(result.message).toMatch(/login não foi bloqueado/);
  });

  it("falha no bloqueio do Auth não é apresentada como sucesso", async () => {
    mocks.updateUserById.mockResolvedValue({ data: null, error: { code: "unexpected_failure", status: 500 } });
    const result = await setUserActive(USER_ID, false);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/bloqueio do login no Auth falhou/);
  });
});
