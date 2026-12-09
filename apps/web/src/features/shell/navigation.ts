import { roles, type Role } from "@/features/auth/api";

const operations = ["WAREHOUSE", "MANAGER"] as const;

export type NavItem = {
  label: string;
  short: string;
  path?: string;
  roles: readonly Role[];
};

export const navigation: { label: string; items: NavItem[] }[] = [
  {
    label: "Utama",
    items: [{ label: "Dashboard", short: "DB", path: "/", roles }],
  },
  {
    label: "Master data",
    items: [
      { label: "Produk", short: "PR", roles },
      { label: "Pemasok", short: "PM", roles: ["PURCHASING"] },
      { label: "Pelanggan", short: "PL", roles: ["SALES"] },
      { label: "Gudang", short: "GD", roles },
    ],
  },
  {
    label: "Operasional",
    items: [
      { label: "Inventaris", short: "IV", roles: operations },
      { label: "Pembelian", short: "PB", roles: [...operations, "PURCHASING"] },
      { label: "Penjualan", short: "PJ", roles: [...operations, "SALES"] },
    ],
  },
  {
    label: "Sistem",
    items: [
      { label: "Laporan", short: "LP", roles: ["MANAGER"] },
      { label: "Pengguna", short: "PG", path: "/pengguna", roles: ["ADMIN"] },
      { label: "Audit log", short: "AL", roles: ["MANAGER"] },
      { label: "Profil saya", short: "PS", path: "/profil", roles },
    ],
  },
];

export function visibleNavigation(role: Role) {
  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.roles.includes(role)),
    }))
    .filter((group) => group.items.length > 0);
}
