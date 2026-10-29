import { describe, expect, it } from "vitest";

import { isActivePath, navigationFor } from "./nav";

const hrefs = (role: "admin" | "seller") => navigationFor(role).flatMap((section) => section.items.map((item) => item.href));

describe("navigationFor", () => {
  it("vendedor não vê a área administrativa", () => {
    expect(hrefs("seller")).toEqual(["/visao-geral", "/perfil"]);
    expect(hrefs("seller").some((href) => href.startsWith("/admin"))).toBe(false);
  });

  it("administrador vê a área comercial e a administrativa", () => {
    expect(hrefs("admin")).toContain("/admin/usuarios");
    expect(hrefs("admin")).toContain("/visao-geral");
  });
});

describe("isActivePath", () => {
  it("marca a página e as subpáginas", () => {
    expect(isActivePath("/admin/usuarios", "/admin/usuarios")).toBe(true);
    expect(isActivePath("/admin/usuarios/1", "/admin/usuarios")).toBe(true);
    expect(isActivePath("/admin/usuarios-x", "/admin/usuarios")).toBe(false);
  });
});
