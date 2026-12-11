export const prefix = "G02V1-";
export const anchor = "2026-12-11";
export const quantity = (value) => value.toFixed(3);
export const money = (cents) =>
  `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
export const date = (offset) =>
  new Date(Date.parse(anchor) + offset * 86_400_000).toISOString().slice(0, 10);

const categories = [
  [
    "Kertas & Buku",
    ["Kertas A4 80 gsm", "Buku Notula A5", "Memo Kotak A6", "Kertas Warna A4"],
  ],
  [
    "Alat Tulis",
    [
      "Pulpen Gel Biru",
      "Pensil Mekanik 0,5 mm",
      "Spidol Papan Hitam",
      "Stabilo Kuning",
    ],
  ],
  [
    "Arsip",
    [
      "Map Lever Arch A4",
      "Folder Gantung",
      "Pemisah Arsip A4",
      "Amplop Dokumen C4",
    ],
  ],
  [
    "Perlengkapan Meja",
    [
      "Stapler Desktop",
      "Isi Staples No. 10",
      "Klip Binder 25 mm",
      "Gunting Kantor 17 cm",
    ],
  ],
  [
    "Kemasan",
    [
      "Pita Perekat Bening",
      "Label Alamat 70 × 35",
      "Kotak Dokumen A4",
      "Kantong Kirim A4",
    ],
  ],
  [
    "Presentasi",
    [
      "Kartu Indeks A7",
      "Lembar Laminasi A4",
      "Sampul Jilid A4",
      "Penunjuk Presentasi",
    ],
  ],
];

const records = (kind, names) =>
  names.map((name, index) => ({
    code: prefix + kind + String(index + 1).padStart(2, "0"),
    name,
  }));

export const master = {
  categories: records(
    "CAT",
    categories.map(([name]) => name),
  ),
  units: records("U", ["Pcs", "Pak", "Boks", "Rim", "Set"]),
  suppliers: records("SUP", [
    "Kertas Pendar Lestari",
    "Lini Tulis Arunika",
    "Arsip Bentala",
    "Rekat Lembayung",
    "Meja Karsa Prima",
    "Kemas Fajar Kencana",
  ]),
  customers: records("CUS", [
    "Studio Puspa Aksara",
    "Kantor Nusa Lentera",
    "Ruang Karya Lazuardi",
    "Atelier Sora Kencana",
    "Pusat Belajar Tunas Sagara",
    "Klinik Citra Awan",
    "Konsultan Lini Embun",
    "Lab Rupa Tanjung",
    "Koperasi Pagi Arunika",
  ]),
  warehouses: records("WH", [
    "Depo Cakrawala Barat",
    "Depo Cakrawala Timur",
    "Hub Karsa Selatan",
  ]),
};

export const products = categories.flatMap(([, names], category) =>
  names.map((name, index) => {
    const number = category * 4 + index;
    const cost = BigInt(845_025 + (number % 9) * 235_050);
    return {
      sku: prefix + "SKU" + String(number + 1).padStart(2, "0"),
      name,
      category,
      unit: number === 0 ? 3 : [0, 1, 2, 4][number % 4],
      purchasePrice: money(cost),
      sellingPrice: money(cost + 380_075n),
      minimumStock: quantity(12 + index * 2),
    };
  }),
);

export const orders = {
  purchase: Array.from({ length: 9 }, (_, index) => ({
    index,
    warehouse: index % 3,
    party: index % master.suppliers.length,
    product: (index * 2) % products.length,
    ordered: 28 + index * 2,
    date: date(index * 3 - 28),
    fulfillment: (index + 1) % 3,
  })),
  sales: Array.from({ length: 15 }, (_, index) => ({
    index,
    warehouse: (index + 1) % 3,
    party: index % master.customers.length,
    product: (index * 2 + 2) % products.length,
    ordered: 6 + index,
    date: date(index * 2 - 28),
    fulfillment: (index + 2) % 3,
  })),
};
