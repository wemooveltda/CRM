import { describe, expect, it } from "vitest";

import { dbErrorMessage } from "./action-result";

describe("dbErrorMessage", () => {
  it("mostra as mensagens das regras de negócio do banco", () => {
    expect(dbErrorMessage({ code: "P0001", message: "Não é possível remover o último administrador ativo." })).toBe(
      "Não é possível remover o último administrador ativo.",
    );
  });

  it("não expõe mensagens técnicas de permissão", () => {
    expect(dbErrorMessage({ code: "42501", message: 'new row violates row-level security policy for table "leads"' })).toBe(
      "Você não tem permissão para esta ação.",
    );
    expect(dbErrorMessage({ code: "42501", message: "permission denied for table audit_logs" })).toBe(
      "Você não tem permissão para esta ação.",
    );
  });

  it("usa mensagem genérica para erros desconhecidos", () => {
    expect(dbErrorMessage({ code: "XX000", message: "internal detail" })).toBe("Não foi possível salvar. Tente de novo.");
    expect(dbErrorMessage(null, "Falhou.")).toBe("Falhou.");
  });
});
