import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  changeUserRole: vi.fn(),
  setUserActive: vi.fn(),
  updateUserProfile: vi.fn(),
}));

vi.mock("../actions/user-actions", () => actions);

import type { UserListItem } from "../data/get-users";

import { UsersTable } from "./users-table";

const user = (overrides: Partial<UserListItem>): UserListItem => ({
  id: "11111111-1111-1111-1111-111111111111",
  email: "vendedor@wemoove.com.br",
  fullName: "Vendedor Um",
  phone: null,
  role: "seller",
  isActive: true,
  deactivatedAt: null,
  createdAt: "2026-10-29T12:00:00Z",
  ...overrides,
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("UsersTable", () => {
  it("desativar exige confirmação e mostra o resultado real", async () => {
    actions.setUserActive.mockResolvedValue({ ok: true, message: "Usuário desativado. O histórico comercial foi preservado." });
    const ui = userEvent.setup();
    render(<UsersTable users={[user({})]} currentUserId="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" />);

    await ui.click(screen.getByRole("button", { name: "Desativar" }));
    expect(actions.setUserActive).not.toHaveBeenCalled();
    expect(screen.getByText(/Os leads e o histórico dela são mantidos/)).toBeInTheDocument();

    await ui.click(screen.getByRole("button", { name: "Confirmar desativação" }));
    expect(actions.setUserActive).toHaveBeenCalledWith("11111111-1111-1111-1111-111111111111", false);
    expect(await screen.findByRole("status")).toHaveTextContent("Usuário desativado.");
  });

  it("erro do servidor aparece como erro", async () => {
    actions.changeUserRole.mockResolvedValue({ ok: false, message: "Não é possível remover o último administrador ativo." });
    const ui = userEvent.setup();
    render(<UsersTable users={[user({ role: "admin" })]} currentUserId="x" />);
    await ui.selectOptions(screen.getByLabelText("Perfil de Vendedor Um"), "seller");
    expect(await screen.findByRole("alert")).toHaveTextContent("último administrador ativo");
  });

  it("o próprio administrador não tem o botão de desativar", () => {
    render(<UsersTable users={[user({ id: "me", role: "admin" })]} currentUserId="me" />);
    const row = screen.getByText("Vendedor Um").closest("li")!;
    expect(within(row).getByText("Você")).toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: "Desativar" })).toBeNull();
  });

  it("usuário desativado pode ser reativado", async () => {
    actions.setUserActive.mockResolvedValue({ ok: true, message: "Usuário reativado." });
    const ui = userEvent.setup();
    render(<UsersTable users={[user({ isActive: false, deactivatedAt: "2026-10-29T12:00:00Z" })]} currentUserId="x" />);
    expect(screen.getByText("Desativado")).toBeInTheDocument();
    await ui.click(screen.getByRole("button", { name: "Reativar" }));
    expect(actions.setUserActive).toHaveBeenCalledWith("11111111-1111-1111-1111-111111111111", true);
  });
});
