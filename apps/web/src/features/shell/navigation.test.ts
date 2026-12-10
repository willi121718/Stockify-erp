import { expect, it } from "vitest";
import { visibleNavigation } from "./navigation";

it.each([
  [
    "ADMIN",
    [
      "Pemasok",
      "Pelanggan",
      "Pengguna",
      "Pembelian",
      "Penjualan",
      "Pengaturan organisasi",
    ],
  ],
  ["WAREHOUSE", ["Pembelian", "Penjualan"]],
  ["PURCHASING", ["Pemasok", "Pembelian"]],
  ["SALES", ["Pelanggan", "Penjualan"]],
  ["MANAGER", ["Pembelian", "Penjualan", "Audit log"]],
] as const)(
  "menerapkan menu master dan inventaris untuk %s",
  (role, roleItems) => {
    const items = visibleNavigation(role).flatMap((group) => group.items);
    const common = [
      "Dashboard",
      "Produk",
      "Kategori",
      "Satuan",
      "Gudang",
      "Inventaris",
      "Profil saya",
      "Laporan",
    ];
    if (role === "ADMIN" || role === "WAREHOUSE" || role === "MANAGER") {
      common.push(
        "Stok Awal",
        "Penyesuaian Stok",
        "Transfer Gudang",
        "Riwayat Stok",
      );
    }
    if (role !== "WAREHOUSE") common.push("Ringkasan Keuangan");
    expect(
      items.find((item) => item.label === "Ringkasan Keuangan")?.path,
    ).toBe(role === "WAREHOUSE" ? undefined : "/laporan/ringkasan-keuangan");
    expect(items.map((item) => item.label).sort()).toEqual(
      [...common, ...roleItems].sort(),
    );
    expect(items.find((item) => item.label === "Gudang")?.path).toBe("/gudang");
    expect(items.find((item) => item.label === "Inventaris")?.path).toBe(
      "/inventaris",
    );
    expect(items.find((item) => item.label === "Produk")?.path).toBe("/produk");
    expect(items.find((item) => item.label === "Penjualan")?.path).toBe(
      role === "PURCHASING" ? undefined : "/penjualan",
    );
    expect(items.find((item) => item.label === "Penjualan")?.path).toBe(
      role === "PURCHASING" ? undefined : "/penjualan",
    );
    expect(items.find((item) => item.label === "Penjualan")?.path).toBe(
      role === "PURCHASING" ? undefined : "/penjualan",
    );
    expect(items.find((item) => item.label === "Penjualan")?.path).toBe(
      role === "PURCHASING" ? undefined : "/penjualan",
    );
    expect(items.find((item) => item.label === "Pemasok")?.path).toBe(
      role === "ADMIN" || role === "PURCHASING" ? "/pemasok" : undefined,
    );
  },
);
