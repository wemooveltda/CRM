import { describe, expect, it } from "vitest";

import { authErrorMessage, linkErrorMessage } from "./auth-errors";
import { safeNextPath } from "./next-path";
import { isPublicPath } from "./routes";
import { isValidEmail, passwordProblem } from "./validation";

describe("safeNextPath", () => {
  it("aceita apenas caminhos internos", () => {
    expect(safeNextPath("/admin/usuarios")).toBe("/admin/usuarios");
    expect(safeNextPath("https://site-malicioso.com", "/x")).toBe("/x");
    expect(safeNextPath("//site-malicioso.com", "/x")).toBe("/x");
    expect(safeNextPath("/\\site-malicioso.com", "/x")).toBe("/x");
    expect(safeNextPath(null, "/x")).toBe("/x");
  });
});

describe("isPublicPath", () => {
  it("libera só login, recuperação e confirmação de link", () => {
    expect(isPublicPath("/entrar")).toBe(true);
    expect(isPublicPath("/recuperar-senha")).toBe(true);
    expect(isPublicPath("/auth/confirm")).toBe(true);
    expect(isPublicPath("/visao-geral")).toBe(false);
    expect(isPublicPath("/admin/usuarios")).toBe(false);
    expect(isPublicPath("/entrar-admin")).toBe(false);
    expect(isPublicPath("/")).toBe(false);
  });
});

describe("validação", () => {
  it("valida e-mail", () => {
    expect(isValidEmail(" Vendedor@WeMoove.com.br ")).toBe(true);
    expect(isValidEmail("sem-arroba")).toBe(false);
  });

  it("exige senha com 8 caracteres, letras e números", () => {
    expect(passwordProblem("curta1")).not.toBeNull();
    expect(passwordProblem("somenteletras")).not.toBeNull();
    expect(passwordProblem("senha2026")).toBeNull();
  });
});

describe("authErrorMessage", () => {
  it("traduz os erros conhecidos", () => {
    expect(authErrorMessage({ code: "invalid_credentials" }, "login")).toBe("E-mail ou senha incorretos.");
    expect(authErrorMessage({ code: "user_banned" }, "login")).toMatch(/desativado/);
    expect(authErrorMessage({ name: "AuthRetryableFetchError" }, "login")).toMatch(/conexão/);
    expect(authErrorMessage({ status: 429 }, "recover")).toMatch(/Muitas tentativas/);
  });

  it("mostra o código quando o erro é desconhecido", () => {
    expect(authErrorMessage({ code: "algo_novo" }, "login")).toMatch(/código: algo_novo/);
  });

  it("explica link expirado", () => {
    expect(linkErrorMessage("link")).toMatch(/expirou/);
    expect(linkErrorMessage("outro")).toBeNull();
  });
});
