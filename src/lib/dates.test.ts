import { describe, expect, it } from "vitest";

import { dayBounds } from "./dates";

describe("dayBounds", () => {
  it("usa o dia de São Paulo (UTC-3), não o dia em UTC", () => {
    // 02:00 UTC de 30/10 ainda é 29/10 em São Paulo.
    const { start, end } = dayBounds(new Date("2026-10-30T02:00:00Z"));
    expect(start.toISOString()).toBe("2026-10-29T03:00:00.000Z");
    expect(end.toISOString()).toBe("2026-10-30T03:00:00.000Z");
  });

  it("funciona em outros fusos", () => {
    const { start } = dayBounds(new Date("2026-10-29T12:00:00Z"), "UTC");
    expect(start.toISOString()).toBe("2026-10-29T00:00:00.000Z");
  });
});
