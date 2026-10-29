import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
}));
const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { ForgotPasswordForm } from "./forgot-password-form";
import { LoginForm } from "./login-form";
import { NewPasswordForm } from "./new-password-form";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  auth.updateUser.mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("LoginForm", () => {
  it("entra e vai para o destino pedido", async () => {
    const user = userEvent.setup();
    render(<LoginForm next="/admin/usuarios" />);
    const submit = screen.getByRole("button", { name: "Entrar" });
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText("E-mail"), "vendedor@wemoove.com.br");
    await user.type(screen.getByLabelText("Senha"), "senha2026");
    await user.click(submit);

    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "vendedor@wemoove.com.br", password: "senha2026" });
    expect(router.replace).toHaveBeenCalledWith("/admin/usuarios");
  });

  it("mostra o erro do servidor e não redireciona", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: "invalid_credentials", status: 400 } });
    const user = userEvent.setup();
    render(<LoginForm next="/visao-geral" />);
    await user.type(screen.getByLabelText("E-mail"), "vendedor@wemoove.com.br");
    await user.type(screen.getByLabelText("Senha"), "errada");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha incorretos.");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("falha de rede vira mensagem clara", async () => {
    auth.signInWithPassword.mockRejectedValue(new TypeError("Failed to fetch"));
    const user = userEvent.setup();
    render(<LoginForm next="/visao-geral" />);
    await user.type(screen.getByLabelText("E-mail"), "vendedor@wemoove.com.br");
    await user.type(screen.getByLabelText("Senha"), "senha2026");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Sem conexão/);
  });
});

describe("ForgotPasswordForm", () => {
  it("pede o link e não revela se o e-mail existe", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText("E-mail"), "alguem@wemoove.com.br");
    await user.click(screen.getByRole("button", { name: "Enviar link" }));
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("alguem@wemoove.com.br", {
      redirectTo: "http://localhost:3000/auth/confirm?next=/nova-senha",
    });
    expect(await screen.findByRole("status")).toHaveTextContent(/Se houver um acesso com este e-mail/);
  });
});

describe("NewPasswordForm", () => {
  it("só salva senha forte e confirmada", async () => {
    const user = userEvent.setup();
    render(<NewPasswordForm />);
    const submit = screen.getByRole("button", { name: "Salvar senha" });

    await user.type(screen.getByLabelText("Nova senha"), "fraca");
    expect(submit).toBeDisabled();
    await user.clear(screen.getByLabelText("Nova senha"));
    await user.type(screen.getByLabelText("Nova senha"), "senha2026");
    await user.type(screen.getByLabelText("Confirme a nova senha"), "senha2027");
    expect(screen.getByText("As senhas não coincidem.")).toBeInTheDocument();
    expect(submit).toBeDisabled();

    await user.clear(screen.getByLabelText("Confirme a nova senha"));
    await user.type(screen.getByLabelText("Confirme a nova senha"), "senha2026");
    await user.click(submit);
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "senha2026" });
    expect(router.replace).toHaveBeenCalledWith("/visao-geral?senha=atualizada");
  });
});
