import { expect, it } from "vitest";
import { financeFilters } from "../src/modules/finance/policy.js";
import { masterPermission } from "../src/modules/master/policy.js";

it("chooses a default period using the database clock and scope using the role", () => {
  expect(financeFilters({}, "ADMIN")).toEqual({
    startDate: null,
    endDate: null,
    scope: "combined",
  });
  expect(financeFilters({}, "MANAGER").scope).toBe("combined");
  expect(financeFilters({}, "SALES").scope).toBe("sales");
  expect(financeFilters({}, "PURCHASING").scope).toBe("purchase");
});

it("validates only complete, ordered calendar ranges of up to 366 days", () => {
  expect(
    financeFilters({ startDate: "2024-01-01", endDate: "2024-12-31" }, "ADMIN")
      .endDate,
  ).toBe("2024-12-31");
  for (const invalid of [
    { startDate: "2026-02-29", endDate: "2026-03-01" },
    { startDate: "2026-13-01", endDate: "2026-12-31" },
    { startDate: "2026-12-02", endDate: "2026-12-01" },
    { startDate: "2024-01-01", endDate: "2025-01-01" },
    { startDate: "2026-12-01" },
    { startDate: ["2026-12-01", "2026-12-02"], endDate: "2026-12-02" },
    { organizationId: "2" },
  ])
    expect(() => financeFilters(invalid, "ADMIN")).toThrow(
      expect.objectContaining({ status: 400 }),
    );
});

it("enforces read-only access and rejects cross-role or unsupported scopes", () => {
  expect(financeFilters({ scope: "purchase" }, "MANAGER").scope).toBe(
    "purchase",
  );
  expect(financeFilters({ scope: "sales" }, "ADMIN").scope).toBe("sales");
  expect(() => financeFilters({ scope: "all" }, "ADMIN")).toThrow(
    expect.objectContaining({ status: 400 }),
  );
  expect(() => financeFilters({ scope: "purchase" }, "SALES")).toThrow(
    expect.objectContaining({ status: 403 }),
  );
  expect(() => financeFilters({ scope: "combined" }, "PURCHASING")).toThrow(
    expect.objectContaining({ status: 403 }),
  );
  expect(() => financeFilters({}, "WAREHOUSE")).toThrow(
    expect.objectContaining({ status: 403 }),
  );
  expect(masterPermission("WAREHOUSE", "financialSummary", false)).toBe(false);
  for (const role of ["ADMIN", "MANAGER", "PURCHASING", "SALES"] as const) {
    expect(masterPermission(role, "financialSummary", false)).toBe(true);
    expect(masterPermission(role, "financialSummary", true)).toBe(false);
  }
});
