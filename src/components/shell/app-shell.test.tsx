import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/visao-geral" }));
vi.mock("@/features/auth/actions/sign-out", () => ({ signOut: vi.fn() }));

import { navigationFor } from "@/features/navigation/nav";

import { AppShell } from "./app-shell";

const shellUser = { name: "Ana", email: "ana@wemoove.com.br", roleLabel: "Vendedor" };

afterEach(cleanup);

describe("AppShell", () => {
  it("vendedor não vê links administrativos", () => {
    render(<AppShell sections={navigationFor("seller")} user={shellUser}>conteúdo</AppShell>);
    expect(screen.queryByRole("link", { name: /Usuários/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Visão geral" })).toHaveAttribute("aria-current", "page");
  });

  it("administrador vê a área administrativa", () => {
    render(<AppShell sections={navigationFor("admin")} user={{ ...shellUser, roleLabel: "Administrador master" }}>x</AppShell>);
    expect(screen.getByRole("link", { name: "Usuários e vendedores" })).toHaveAttribute("href", "/admin/usuarios");
  });

  it("menu do celular abre e fecha com Esc", async () => {
    const ui = userEvent.setup();
    render(<AppShell sections={navigationFor("seller")} user={shellUser}>x</AppShell>);
    await ui.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveAttribute("aria-expanded", "true");
    await ui.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveAttribute("aria-expanded", "false");
  });
});
