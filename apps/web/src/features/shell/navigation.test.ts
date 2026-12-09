import { expect, it } from "vitest";
import { visibleNavigation } from "./navigation";

it.each([
  ["ADMIN", ["Dashboard", "Produk", "Gudang", "Pengguna", "Profil saya"]],
  [
    "WAREHOUSE",
    [
      "Dashboard",
      "Produk",
      "Gudang",
      "Inventaris",
      "Pembelian",
      "Penjualan",
      "Profil saya",
    ],
  ],
  [
    "PURCHASING",
    ["Dashboard", "Produk", "Pemasok", "Gudang", "Pembelian", "Profil saya"],
  ],
  [
    "SALES",
    ["Dashboard", "Produk", "Pelanggan", "Gudang", "Penjualan", "Profil saya"],
  ],
  [
    "MANAGER",
    [
      "Dashboard",
      "Produk",
      "Gudang",
      "Inventaris",
      "Pembelian",
      "Penjualan",
      "Laporan",
      "Audit log",
      "Profil saya",
    ],
  ],
] as const)("menerapkan menu baseline untuk %s", (role, expected) => {
  const items = visibleNavigation(role).flatMap((group) => group.items);
  expect(items.map((item) => item.label)).toEqual(expected);
  expect(items.filter((item) => item.path).map((item) => item.label)).toEqual(
    role === "ADMIN"
      ? ["Dashboard", "Pengguna", "Profil saya"]
      : ["Dashboard", "Profil saya"],
  );
});
