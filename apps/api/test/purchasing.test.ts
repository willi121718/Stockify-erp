import { expect, it } from "vitest";
import { masterPermission } from "../src/modules/master/policy.js";
import {
  orderDraft,
  purchasingList,
  receiptDraft,
} from "../src/modules/purchasing/policy.js";

const ids = [
  "a1234567-1234-4234-a234-123456789012",
  "b1234567-1234-4234-a234-123456789012",
];
const fields = {
  supplierId: ids[0],
  warehouseId: ids[1],
  orderDate: "2026-12-10",
};
const line = (index: number, orderedQuantity: string, unitPrice: string) => ({
  productId: ids[index],
  orderedQuantity,
  unitPrice,
});

it("membulatkan half-up setiap baris sebelum menjumlahkan total", () => {
  const draft = orderDraft(
    { ...fields, items: [line(0, "0.005", "1.00"), line(1, "0.001", "5.00")] },
    false,
  );
  expect(draft.items.map((item) => item.subtotal)).toEqual(["0.01", "0.01"]);
  expect(draft.totalAmount).toBe("0.02");
  expect(
    orderDraft({ ...fields, items: [line(0, "0.001", "4.99")] }, false)
      .totalAmount,
  ).toBe("0.00");
  expect(
    orderDraft(
      { ...fields, items: [line(0, "1", "9999999999999999.99")] },
      false,
    ).totalAmount,
  ).toBe("9999999999999999.99");
});

it("menolak overflow subtotal, overflow total, harga negatif, dan presisi lebih", () => {
  for (const items of [
    [line(0, "2", "9999999999999999.99")],
    [line(0, "1", "9999999999999999.99"), line(1, "1", "0.01")],
    [line(0, "1", "-1")],
    [line(0, "1", "1.001")],
    [line(0, "1.0001", "0")],
  ])
    expect(() => orderDraft({ ...fields, items }, false)).toThrow();
});

it("menolak total, warehouse receipt, dan tipe aksi yang disuntikkan", () => {
  expect(() =>
    orderDraft(
      { ...fields, items: [line(0, "1", "0")], totalAmount: "0" },
      false,
    ),
  ).toThrow();
  expect(() =>
    receiptDraft(
      {
        purchaseOrderId: ids[0],
        warehouseId: ids[1],
        items: [{ productId: ids[1], receivedQuantity: "1" }],
      },
      false,
    ),
  ).toThrow();
  expect(() =>
    receiptDraft(
      {
        purchaseOrderId: ids[0],
        items: [{ productId: ids[1], receivedQuantity: "0" }],
      },
      false,
    ),
  ).toThrow();
});

it("menetapkan tanggal Jakarta untuk filter penerimaan", () => {
  const filter = purchasingList(
    { dateFrom: "2026-12-10", dateTo: "2026-12-10", search: "GR-" + ids[0] },
    "receipts",
  );
  expect(filter.from?.toISOString()).toBe("2026-12-09T17:00:00.000Z");
  expect(filter.to?.toISOString()).toBe("2026-12-10T17:00:00.000Z");
  expect(filter.matchingId).toBe(ids[0]);
  expect(() =>
    purchasingList(
      { dateFrom: "2026-12-11", dateTo: "2026-12-10" },
      "receipts",
    ),
  ).toThrow();
});

it("memberi Purchasing mutasi PO dan Warehouse mutasi receipt", () => {
  expect(masterPermission("PURCHASING", "purchaseOrders", true)).toBe(true);
  expect(masterPermission("PURCHASING", "goodsReceipts", true)).toBe(false);
  expect(masterPermission("WAREHOUSE", "purchaseOrders", true)).toBe(false);
  expect(masterPermission("WAREHOUSE", "goodsReceipts", true)).toBe(true);
  expect(masterPermission("MANAGER", "goodsReceipts", false)).toBe(true);
  expect(masterPermission("MANAGER", "goodsReceipts", true)).toBe(false);
  expect(masterPermission("SALES", "purchaseOrders", false)).toBe(false);
});
