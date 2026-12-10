import { expect, it } from "vitest";
import { masterPermission } from "../src/modules/master/policy.js";
import {
  documentNumber,
  issueDraft,
  orderDraft,
  salesList,
} from "../src/modules/sales/policy.js";

const customerId = "a1234567-1234-4234-a234-123456789012";
const warehouseId = "b1234567-1234-4234-a234-123456789012";
const header = { customerId, warehouseId, orderDate: "2026-12-10" };
const productId = (index: number) =>
  "c1234567-1234-4234-a234-" + String(index).padStart(12, "0");
const line = (index: number, orderedQuantity: string, unitPrice: string) => ({
  productId: productId(index),
  orderedQuantity,
  unitPrice,
});

it("menghitung total penjualan dari subtotal per baris dengan half-up eksak", () => {
  const draft = orderDraft(
    {
      ...header,
      items: [
        line(1, "0.005", "1.00"),
        line(2, "0.001", "5.00"),
        line(3, "1", "0"),
      ],
    },
    false,
  );
  expect(draft.items.map((item) => item.subtotal)).toEqual([
    "0.01",
    "0.01",
    "0.00",
  ]);
  expect(draft.totalAmount).toBe("0.02");
  expect(
    orderDraft(
      {
        ...header,
        items: [line(1, "1", "9999999999999999.99")],
      },
      false,
    ).totalAmount,
  ).toBe("9999999999999999.99");
});

it("menolak harga negatif, presisi berlebih, dan overflow baris atau total", () => {
  for (const items of [
    [line(1, "1", "-1")],
    [line(1, "1", "1.001")],
    [line(1, "1.0001", "0")],
    [line(1, "2", "9999999999999999.99")],
    [line(1, "1", "9999999999999999.99"), line(2, "1", "0.01")],
  ])
    expect(() => orderDraft({ ...header, items }, false)).toThrow();
});

it("membatasi dokumen ke 12 produk unik dan hanya mengizinkan kolom draf", () => {
  const items = Array.from({ length: 12 }, (_, index) => line(index, "1", "0"));
  expect(orderDraft({ ...header, items }, false).items).toHaveLength(12);
  for (const input of [
    { ...header, items: [...items, line(12, "1", "0")] },
    { ...header, items: [items[0], items[0]] },
    { ...header, items, organizationId: 2 },
    { ...header, items, totalAmount: "1.00" },
    { ...header, items: [{ ...items[0], subtotal: "1.00" }] },
  ])
    expect(() => orderDraft(input, false)).toThrow();
  const issue = {
    salesOrderId: customerId,
    items: items.map((item) => ({
      productId: item.productId,
      issuedQuantity: "1.001",
    })),
  };
  expect(issueDraft(issue, false).items).toHaveLength(12);
  for (const input of [
    { ...issue, warehouseId },
    { ...issue, status: "POSTED" },
    { ...issue, items: [{ productId: productId(0), issuedQuantity: "0" }] },
    {
      ...issue,
      items: [
        ...issue.items,
        { productId: productId(12), issuedQuantity: "1" },
      ],
    },
    { ...issue, items: [issue.items[0], issue.items[0]] },
  ])
    expect(() => issueDraft(input, false)).toThrow();
});

it("memfilter nomor dokumen, tanggal Jakarta, dan status penjualan", () => {
  const search = documentNumber("issues", customerId);
  expect(search).toBe("GI-" + customerId.toUpperCase());
  const list = salesList(
    { search, dateFrom: "2026-12-10", dateTo: "2026-12-10" },
    "issues",
  );
  expect(list.matchingId?.toLowerCase()).toBe(customerId);
  expect(list.from?.toISOString()).toBe("2026-12-09T17:00:00.000Z");
  expect(list.to?.toISOString()).toBe("2026-12-10T17:00:00.000Z");
  expect(() => salesList({ status: "RECEIVED" }, "orders")).toThrow();
  expect(() => salesList({ organizationId: 2 }, "issues")).toThrow();
  expect(() => salesList({ dateFrom: "2026-02-30" }, "orders")).toThrow();
});

it("memisahkan izin pengelolaan SO dan GI dari peran baca saja", () => {
  const access = {
    ADMIN: [true, true, true, true],
    SALES: [true, true, true, false],
    WAREHOUSE: [true, false, true, true],
    MANAGER: [true, false, true, false],
    PURCHASING: [false, false, false, false],
  } as const;
  for (const role of [
    "ADMIN",
    "SALES",
    "WAREHOUSE",
    "MANAGER",
    "PURCHASING",
  ] as const) {
    expect([
      masterPermission(role, "salesOrders", false),
      masterPermission(role, "salesOrders", true),
      masterPermission(role, "goodsIssues", false),
      masterPermission(role, "goodsIssues", true),
    ]).toEqual(access[role]);
  }
});
