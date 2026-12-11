import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatIdr } from "@/features/master/resources";
import { StatusTag } from "@/features/shell/StatusTag";
import {
  decimal,
  isOrder,
  movementLabels,
  movementSource,
  reports,
  statusLabel,
  time,
  type Balance,
  type Dataset,
  type Document,
  type DocumentDataset,
  type LowStock,
  type Movement,
  type ReportRow,
} from "./model";

const link = "break-all font-medium text-link hover:underline";
type Column<T> = readonly [string, (row: T) => ReactNode];

const productColumn: Column<Balance | LowStock | Movement> = [
  "Produk",
  ({ product }) => (
    <>
      <span className="block font-medium">{product.sku}</span>
      <span className="text-muted">{product.name}</span>
    </>
  ),
];
const warehouseColumn: Column<Balance | Movement> = [
  "Gudang",
  ({ warehouse }) => warehouse.name,
];
const unitsColumn: Column<Balance | LowStock | Movement> = [
  "Satuan",
  ({ product }) => product.unit.code,
];
const inventory: Column<Balance>[] = [
  productColumn,
  warehouseColumn,
  unitsColumn,
  ["Saldo", (row) => decimal(row.quantityOnHand)],
  [
    "Status produk",
    (row) => (
      <StatusTag
        status={row.product.isActive ? "ACTIVE" : "INACTIVE"}
        label={row.product.isActive ? "Aktif" : "Nonaktif"}
      />
    ),
  ],
];
const lowStock: Column<LowStock>[] = [
  productColumn,
  unitsColumn,
  ["Saldo organisasi", (row) => decimal(row.quantityOnHand)],
  ["Minimum", (row) => decimal(row.minimumStock)],
  ["Kekurangan", (row) => decimal(row.shortage)],
];
const movements = (timezone: string): Column<Movement>[] => [
  ["Waktu posting", (row) => time(row.createdAt, timezone)],
  productColumn,
  warehouseColumn,
  unitsColumn,
  [
    "Tipe",
    (row) =>
      (row.movementType === "INCREASE" ? "Masuk" : "Keluar") +
      (row.referenceType && movementLabels[row.referenceType]
        ? " · " + movementLabels[row.referenceType]
        : ""),
  ],
  ["Urutan", (row) => row.postingSequence],
  ["Sebelum", (row) => decimal(row.quantityBefore)],
  ["Delta", (row) => decimal(row.quantityDelta)],
  ["Sesudah", (row) => decimal(row.quantityAfter)],
  ["Petugas", (row) => row.actor.name],
  [
    "Sumber",
    (row) => {
      const source = movementSource(row);
      return source ? (
        <Link className={link} to={source.path}>
          {source.label}
        </Link>
      ) : (
        [row.referenceType, row.referenceId, row.referenceLine]
          .filter(Boolean)
          .join(" · ") || "—"
      );
    },
  ],
];

function documents(
  dataset: DocumentDataset,
  finance: boolean,
  timezone: string,
): Column<Document>[] {
  const spec = reports[dataset];
  const order = isOrder(dataset);
  return [
    [
      "Dokumen",
      (row) => (
        <Link className={link} to={spec.path(row.id)}>
          {row.number}
        </Link>
      ),
    ],
    [
      spec.party === "suppliers" ? "Pemasok" : "Pelanggan",
      (row) => row.party.name,
    ],
    ["Gudang", (row) => row.warehouse.name],
    [
      "Status",
      (row) => (
        <StatusTag
          status={row.status}
          label={statusLabel(dataset, row.status)}
        />
      ),
    ],
    ...(order
      ? ([
          ["Tanggal pesanan", (row) => row.orderDate],
          ["Dikonfirmasi", (row) => time(row.confirmedAt, timezone)],
          [
            "Baris terpenuhi",
            (row) => `${row.completedLines} / ${row.lineCount}`,
          ],
          ...(finance
            ? ([
                [
                  "Total pesanan",
                  (row) => (row.totalAmount ? formatIdr(row.totalAmount) : "—"),
                ],
              ] as Column<Document>[])
            : []),
        ] as Column<Document>[])
      : ([
          [
            "Pesanan induk",
            (row) =>
              row.order && (
                <Link
                  className={link}
                  to={
                    spec.party === "suppliers"
                      ? reports["purchase-orders"].path(row.order.id)
                      : reports["sales-orders"].path(row.order.id)
                  }
                >
                  {row.order.number}
                </Link>
              ),
          ],
          ["Waktu posting", (row) => time(row.postedAt, timezone)],
          ["Dibuat", (row) => time(row.createdAt, timezone)],
          ["Referensi", (row) => row.reference ?? "—"],
          [
            "Kuantitas per produk",
            (row) => (
              <ul>
                {row.lines?.map((line) => (
                  <li key={line.sku}>
                    {line.sku} · {decimal(line.quantity)} {line.unit}
                  </li>
                ))}
              </ul>
            ),
          ],
          ...(finance
            ? ([
                [
                  "Nilai teralokasi",
                  (row) =>
                    row.allocatedAmount ? formatIdr(row.allocatedAmount) : "—",
                ],
              ] as Column<Document>[])
            : []),
        ] as Column<Document>[])),
  ];
}

function Table<T extends { id: string }>({
  columns,
  rows,
  label,
}: {
  columns: Column<T>[];
  rows: T[];
  label: string;
}) {
  if (!rows.length)
    return (
      <p className="py-5 text-sm text-muted">
        Tidak ada data untuk ditampilkan.
      </p>
    );
  return (
    <div
      className="max-w-full overflow-x-auto"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table
        className="w-full min-w-[36rem] text-left text-sm"
        aria-label={label}
      >
        <thead className="border-b border-line bg-background text-muted">
          <tr>
            {columns.map(([title]) => (
              <th
                className="min-w-24 px-3 py-3 font-medium"
                key={title}
                scope="col"
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.id} className="hover:bg-accent/50">
              {columns.map(([title, value]) => (
                <td key={title} className="px-3 py-3 align-top tabular-nums">
                  {value(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReportTable({
  dataset,
  rows,
  timezone,
  financial = false,
}: {
  dataset: Dataset;
  rows: ReportRow[];
  timezone: string;
  financial?: boolean;
}) {
  const label = reports[dataset].label;
  if (dataset === "inventory")
    return <Table columns={inventory} rows={rows as Balance[]} label={label} />;
  if (dataset === "low-stock")
    return <Table columns={lowStock} rows={rows as LowStock[]} label={label} />;
  if (dataset === "movements")
    return (
      <Table
        columns={movements(timezone)}
        rows={rows as Movement[]}
        label={label}
      />
    );
  return (
    <Table
      columns={documents(dataset, financial, timezone)}
      rows={rows as Document[]}
      label={label}
    />
  );
}
