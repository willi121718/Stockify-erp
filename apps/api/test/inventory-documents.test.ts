import { expect, it } from "vitest";
import { Prisma } from "../src/generated/prisma/client.js";
import { masterPermission } from "../src/modules/master/policy.js";
import {
  adjustmentDraft,
  checkDraft,
  checkSnapshot,
  transferDraft,
} from "../src/modules/inventory/document-policy.js";

const productId = "a1234567-1234-4234-a234-123456789012";
const warehouseId = "b1234567-1234-4234-a234-123456789012";

it("merekam snapshot desimal dan sequence, termasuk saldo nol", () => {
  const item = adjustmentDraft({
    operationType: "STOCK_ADJUSTMENT",
    warehouseId,
    reason: "Hitung ulang",
    items: [
      {
        productId,
        countedQuantity: "0.000",
        expectedQuantity: "1.010",
        expectedSequence: 3,
      },
    ],
  }).items[0];
  expect(item.countedQuantity).toBe("0.000");
  expect(() =>
    checkSnapshot(
      item.expectedQuantity,
      item.expectedSequence,
      new Prisma.Decimal("1.01"),
      3,
    ),
  ).not.toThrow();
  expect(() =>
    checkSnapshot(
      item.expectedQuantity,
      item.expectedSequence,
      new Prisma.Decimal("1.01"),
      5,
    ),
  ).toThrow("Saldo stok berubah");
});

it("menolak saldo awal nol, baris duplikat, dan mass assignment", () => {
  const opening = {
    operationType: "OPENING_STOCK",
    warehouseId,
    reason: "Saldo awal",
  };
  const row = { productId, countedQuantity: "1.123" };
  expect(
    adjustmentDraft({ ...opening, items: [row] }).items[0].expectedSequence,
  ).toBe(0);
  expect(() =>
    adjustmentDraft({ ...opening, items: [{ ...row, countedQuantity: "0" }] }),
  ).toThrow();
  expect(() =>
    adjustmentDraft({
      ...opening,
      items: [row, { ...row, productId: productId.toUpperCase() }],
    }),
  ).toThrow();
  expect(() =>
    adjustmentDraft({ ...opening, items: [row], organizationId: 2 }),
  ).toThrow();
});

it("menolak gudang transfer yang sama, kuantitas nol dan versi draf lama", () => {
  const transfer = {
    sourceWarehouseId: warehouseId,
    destinationWarehouseId: warehouseId.toUpperCase(),
    items: [{ productId, quantity: "1" }],
  };
  expect(() => transferDraft(transfer, false)).toThrow("berbeda");
  expect(() =>
    transferDraft(
      {
        ...transfer,
        destinationWarehouseId: productId,
        items: [{ productId, quantity: "0" }],
      },
      false,
    ),
  ).toThrow("positif");
  expect(() => checkDraft("POSTED", 2, 2)).toThrow("ditutup");
  expect(() => checkDraft("DRAFT", 2, 1)).toThrow("telah berubah");
});

it("membatasi histori dokumen dan mutasi menurut peran", () => {
  expect(masterPermission("ADMIN", "inventoryDocuments", true)).toBe(true);
  expect(masterPermission("WAREHOUSE", "inventoryDocuments", true)).toBe(true);
  expect(masterPermission("MANAGER", "inventoryDocuments", false)).toBe(true);
  expect(masterPermission("MANAGER", "inventoryDocuments", true)).toBe(false);
  expect(masterPermission("SALES", "inventoryDocuments", false)).toBe(false);
  expect(masterPermission("PURCHASING", "inventoryDocuments", false)).toBe(
    false,
  );
});
