import { roles, type Role } from "@/features/auth/api";

import {
  financePath,
  financeRoles,
  financeTitle,
} from "@/features/finance/model";
import { masterResources } from "@/features/master/resources";
import { salesRoles } from "@/features/sales/model";
import { purchaseRoles } from "@/features/purchasing/model";
import {
  operationReadRoles,
  operations as inventoryOperations,
} from "@/features/inventory/operation-types";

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
    items: [...masterResources],
  },
  {
    label: "Operasional",
    items: [
      { label: "Inventaris", short: "IV", path: "/inventaris", roles },
      ...inventoryOperations.map((operation) => ({
        ...operation,
        roles: operationReadRoles,
      })),
      {
        label: "Riwayat Stok",
        short: "RS",
        path: "/riwayat-stok",
        roles: operationReadRoles,
      },
      {
        label: "Pembelian",
        short: "PB",
        path: "/pembelian",
        roles: purchaseRoles,
      },
      {
        label: "Penjualan",
        short: "PJ",
        path: "/penjualan",
        roles: salesRoles,
      },
    ],
  },
  {
    label: "Sistem",
    items: [
      {
        label: financeTitle,
        short: "RK",
        path: financePath,
        roles: financeRoles,
      },
      { label: "Laporan", short: "LP", path: "/laporan", roles },
      { label: "Pengguna", short: "PG", path: "/pengguna", roles: ["ADMIN"] },
      { label: "Audit log", short: "AL", path: "/audit", roles: ["MANAGER"] },
      {
        label: "Pengaturan organisasi",
        short: "PO",
        path: "/pengaturan",
        roles: ["ADMIN"],
      },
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
