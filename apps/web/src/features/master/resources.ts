import { roles, type Role } from "@/features/auth/api";

export type MasterResource =
  | "categories"
  | "units"
  | "products"
  | "suppliers"
  | "customers"
  | "warehouses";

export const masterResources = [
  {
    resource: "products",
    label: "Produk",
    path: "/produk",
    short: "PR",
    roles,
    editors: ["ADMIN", "WAREHOUSE"],
    description: "Kelola katalog produk dan nilai referensi operasional.",
  },
  {
    resource: "categories",
    label: "Kategori",
    path: "/kategori",
    short: "KT",
    roles,
    editors: ["ADMIN", "WAREHOUSE"],
    description: "Kelompokkan produk berdasarkan kategori.",
  },
  {
    resource: "units",
    label: "Satuan",
    path: "/satuan",
    short: "ST",
    roles,
    editors: ["ADMIN", "WAREHOUSE"],
    description: "Kelola satuan dasar untuk produk.",
  },
  {
    resource: "suppliers",
    label: "Pemasok",
    path: "/pemasok",
    short: "PM",
    roles: ["ADMIN", "PURCHASING"],
    editors: ["ADMIN", "PURCHASING"],
    description: "Simpan data kontak pemasok untuk proses pembelian.",
  },
  {
    resource: "customers",
    label: "Pelanggan",
    path: "/pelanggan",
    short: "PL",
    roles: ["ADMIN", "SALES"],
    editors: ["ADMIN", "SALES"],
    description: "Simpan data kontak pelanggan untuk proses penjualan.",
  },
  {
    resource: "warehouses",
    label: "Gudang",
    path: "/gudang",
    short: "GD",
    roles,
    editors: ["ADMIN", "WAREHOUSE"],
    description: "Kelola lokasi penyimpanan dan status gudang.",
  },
] as const satisfies readonly {
  resource: MasterResource;
  label: string;
  path: string;
  short: string;
  roles: readonly Role[];
  editors: readonly Role[];
  description: string;
}[];

export type MasterSpec = (typeof masterResources)[number];
export const canReadMaster = (spec: MasterSpec, role: Role) =>
  (spec.roles as readonly Role[]).includes(role);
export const canEditMaster = (spec: MasterSpec, role: Role) =>
  (spec.editors as readonly Role[]).includes(role);

export type Reference = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  description?: string | null;
};
export type Partner = Reference & {
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
};
export type Product = {
  id: string;
  sku: string;
  name: string;
  isActive: boolean;
  description: string | null;
  categoryId: string;
  unitId: string;
  category: Reference;
  unit: Reference;
  purchasePrice?: string;
  sellingPrice: string;
  minimumStock: string;
};
export type MasterRecord =
  Product | Reference | Partner | (Reference & { address: string | null });
export type MasterList<T = MasterRecord> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export function formatIdr(amount: string) {
  const [whole, fraction] = amount.split(".");
  return `Rp ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}${fraction ? "," + fraction : ""}`;
}
