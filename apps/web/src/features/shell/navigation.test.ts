import { expect, it } from "vitest";
import { visibleNavigation } from "./navigation";

it.each([
  ["ADMIN", ["Pemasok", "Pelanggan", "Pengguna"]],
  ["WAREHOUSE", ["Inventaris", "Pembelian", "Penjualan"]],
  ["PURCHASING", ["Pemasok", "Pembelian"]],
  ["SALES", ["Pelanggan", "Penjualan"]],
  ["MANAGER", ["Inventaris", "Pembelian", "Penjualan", "Laporan", "Audit log"]],
] as const)("menerapkan menu master WP-C01 untuk %s", (role, roleItems) => {
  const items = visibleNavigation(role).flatMap((group) => group.items);
  const common = [
    "Dashboard",
    "Produk",
    "Kategori",
    "Satuan",
    "Gudang",
    "Profil saya",
  ];
  expect(items.map((item) => item.label).sort()).toEqual(
    [...common, ...roleItems].sort(),
  );
  expect(items.find((item) => item.label === "Gudang")?.path).toBeUndefined();
  expect(items.find((item) => item.label === "Produk")?.path).toBe("/produk");
  expect(items.find((item) => item.label === "Pemasok")?.path).toBe(
    role === "ADMIN" || role === "PURCHASING" ? "/pemasok" : undefined,
  );
});
