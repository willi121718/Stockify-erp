import { expect, it } from "vitest";
import { Prisma } from "../src/generated/prisma/client.js";
import {
  decimalString,
  listOptions,
  masterPermission,
  normalizedCode,
  productInput,
  referenceInput,
} from "../src/modules/master/policy.js";
import { productDto } from "../src/modules/master/products.js";

it("menormalkan kode dan menolak format yang tidak bisa disimpan", () => {
  expect(normalizedCode("  ab-01  ")).toBe("AB-01");
  for (const invalid of ["", "A B", "x".repeat(41)])
    expect(() => normalizedCode(invalid)).toThrow();
});

it("menjaga batas presisi desimal tanpa menerima number", () => {
  expect(decimalString("9999999999999999.99", 2)).toBe("9999999999999999.99");
  expect(decimalString("999999999999999.999", 3)).toBe("999999999999999.999");
  expect(decimalString("0", 2)).toBe("0");
  for (const invalid of [
    1,
    "-1.00",
    "NaN",
    "1,25",
    "1e3",
    "1.001",
    "10000000000000000.00",
  ]) {
    expect(() => decimalString(invalid, 2)).toThrow();
  }
});

it("menolak mass assignment, scope client, dan PATCH kosong", () => {
  expect(() =>
    referenceInput(
      { code: "KG", name: "Kilogram", organizationId: 2 },
      true,
      false,
    ),
  ).toThrow();
  expect(() => referenceInput({}, false, false)).toThrow();
  expect(() =>
    referenceInput({ description: "tidak berlaku" }, false, false),
  ).toThrow();
  expect(() => productInput({ stockBalance: "10" }, false)).toThrow();
  expect(referenceInput({ name: " Kilogram " }, false, false).name).toBe(
    "Kilogram",
  );
});

it("membatasi pagination dan memperlakukan wildcard pencarian sebagai karakter literal", () => {
  expect(
    listOptions({
      page: "2",
      pageSize: "5",
      status: "inactive",
      search: "A_%",
    }),
  ).toMatchObject({
    page: 2,
    skip: 5,
    isActive: false,
    search: "A\\_\\%",
  });
  expect(() => listOptions({ pageSize: "101" })).toThrow();
  expect(() => listOptions({ status: "random" })).toThrow();
  expect(() => listOptions({ categoryId: "not-a-uuid" }, true)).toThrow();
});

it("menerapkan akses backend sesuai keputusan WP-C01", () => {
  expect(masterPermission("ADMIN", "customers", true)).toBe(true);
  expect(masterPermission("WAREHOUSE", "products", true)).toBe(true);
  expect(masterPermission("WAREHOUSE", "suppliers", false)).toBe(false);
  expect(masterPermission("PURCHASING", "suppliers", true)).toBe(true);
  expect(masterPermission("PURCHASING", "customers", false)).toBe(false);
  expect(masterPermission("SALES", "customers", true)).toBe(true);
  expect(masterPermission("SALES", "products", true)).toBe(false);
  expect(masterPermission("MANAGER", "categories", false)).toBe(true);
  expect(masterPermission("MANAGER", "categories", true)).toBe(false);
});

it("mengirim desimal string dan menghilangkan harga beli untuk Sales", () => {
  const ref = { id: "ref", code: "UJI", name: "Uji", isActive: true };
  const row = {
    id: "item",
    sku: "UJI",
    name: "Uji",
    categoryId: "ref",
    unitId: "ref",
    category: ref,
    unit: ref,
    isActive: true,
    description: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    purchasePrice: new Prisma.Decimal("9999999999999999.9"),
    sellingPrice: new Prisma.Decimal(0),
    minimumStock: new Prisma.Decimal("0.01"),
  };
  expect(productDto(row, true)).toMatchObject({
    purchasePrice: "9999999999999999.90",
    sellingPrice: "0.00",
    minimumStock: "0.010",
  });
  expect(productDto(row, false)).not.toHaveProperty("purchasePrice");
});
