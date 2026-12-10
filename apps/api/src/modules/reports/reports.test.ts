import { describe, expect, it } from "vitest";
import { masterPermission } from "../master/policy.js";
import { csvCell, exportCsv } from "./csv.js";
import {
  datasets,
  financialFields,
  limitExport,
  reportFilters,
} from "./policy.js";

describe("report filters and CSV", () => {
  it("uses the same allowlists for list and export", () => {
    expect(reportFilters("inventory", {})).toMatchObject({
      page: 1,
      pageSize: 20,
      skip: 0,
    });
    expect(
      reportFilters("inventory", { page: "2", pageSize: "3", search: "A_%" }),
    ).toMatchObject({ skip: 3, search: "A\\_\\%" });
    expect(() =>
      reportFilters("low-stock", { warehouseId: "anything" }),
    ).toThrow();
    expect(() => reportFilters("inventory", { organizationId: "1" })).toThrow();
    expect(() =>
      reportFilters("goods-issues", { startDate: "2026-02-29" }),
    ).toThrow();
    expect(() =>
      reportFilters("goods-issues", { status: "RECEIVED" }),
    ).toThrow();
  });
  it("quotes multiline Unicode text and blocks hidden formula triggers", () => {
    expect(csvCell('Beras, "Jepang"\r\n東京')).toBe(
      '"Beras, ""Jepang""\r\n東京"',
    );
    for (const text of [
      "=1",
      "   -1",
      "\t+1",
      "\u200B\u00A0@A",
      "\r\n=1",
      "\u0000+1",
      "\tSKU",
    ]) {
      expect(csvCell(text)).toBe("\"'" + text + '"');
    }
  });
  it("preserves signed exact decimals and rejects an oversized export before serialization", () => {
    expect(csvCell({ decimal: "-999999999999999.123" })).toBe(
      "-999999999999999.123",
    );
    expect(csvCell({ decimal: "0.00" })).toBe("0.00");
    expect(() => csvCell({ decimal: "=1" })).toThrow();
    expect(() => limitExport(5000)).not.toThrow();
    expect(() => limitExport(5001)).toThrow("Persempit filter");
  });
  it("omits financial columns for Warehouse and denies unrelated datasets", () => {
    for (const dataset of [
      "purchase-orders",
      "goods-receipts",
      "sales-orders",
      "goods-issues",
    ] as const) {
      expect(masterPermission("WAREHOUSE", datasets[dataset], false)).toBe(
        true,
      );
      expect(financialFields("WAREHOUSE", dataset)).toBe(false);
      expect(exportCsv(dataset, [], false)).not.toMatch(
        /amount|value|total_idr/,
      );
      expect(exportCsv(dataset, [], true)).toMatch(/_idr/);
    }
    expect(masterPermission("SALES", datasets["purchase-orders"], false)).toBe(
      false,
    );
    expect(
      masterPermission("PURCHASING", datasets["goods-issues"], false),
    ).toBe(false);
    expect(masterPermission("SALES", datasets.movements, false)).toBe(false);
  });
});
