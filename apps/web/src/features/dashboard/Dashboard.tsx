import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { formError, request, type User } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { roleLabel } from "@/features/auth/users";
import { canReadFinance, type Summary } from "@/features/finance/model";
import { ApiStatus } from "@/features/health/ApiStatus";
import { formatIdr } from "@/features/master/resources";
import { ReportTable } from "@/features/reports/ReportTable";
import {
  reportPath,
  reports,
  statusLabel,
  time,
  type Balance,
  type Document,
  type DocumentDataset,
  type LowStock,
  type Movement,
} from "@/features/reports/model";
import { PageHeader } from "@/features/shell/States";
import { StatusTag } from "@/features/shell/StatusTag";

type Bucket = { date: string; value: string };
type Data = {
  timezone: string;
  activeProducts: number;
  activeWarehouses?: number;
  openPurchaseOrders?: number;
  openSalesOrders?: number;
  lowStock: { total: number; items: LowStock[] };
  recent: (Document & { dataset: DocumentDataset })[];
  movements?: Movement[];
  availability?: Balance[];
  pending?: {
    adjustments: number;
    transfers: number;
    receipts: number;
    issues: number;
  };
  financial?: Summary & {
    trend: {
      granularity: "day" | "month";
      purchase?: Bucket[];
      sales?: Bucket[];
      purchaseOrders?: Bucket[];
      salesOrders?: Bucket[];
    };
  };
};

type Metric = [
  label: string,
  value: string | number,
  emphasis?: "warning" | "primary",
];
function Metrics({ items }: { items: Metric[] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map(([label, value, emphasis]) => (
        <div
          key={label}
          className={`rounded-xl border border-line px-4 py-4 shadow-sm ${emphasis === "warning" ? "bg-warning-panel" : emphasis === "primary" ? "bg-accent" : "bg-panel"}`}
        >
          <dt className="text-sm font-medium text-muted">{label}</dt>
          <dd
            className={`mt-2 break-words text-2xl font-semibold tracking-tight tabular-nums ${emphasis === "warning" ? "text-warning" : "text-ink"}`}
          >
            {typeof value === "number" ? value.toLocaleString("id-ID") : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Trend({
  title,
  granularity,
  series,
  empty = "Nilai terposting dalam periode ini adalah Rp 0,00.",
}: {
  title: string;
  granularity: "day" | "month";
  series: Bucket[];
  empty?: string;
}) {
  const [selected, setSelected] = useState<Bucket>();
  const peak = series.reduce<Bucket | undefined>(
    (largest, bucket) =>
      !largest || Number(bucket.value) > Number(largest.value)
        ? bucket
        : largest,
    undefined,
  );
  const maximum = Number(peak?.value ?? "0");
  return (
    <section
      className="min-w-0 rounded-xl border border-line bg-background p-4"
      aria-label={title}
    >
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted">
        {granularity === "day" ? "Harian" : "Bulanan"} · IDR
      </p>
      {maximum === 0 ? (
        <p className="mt-4 text-sm text-muted">{empty}</p>
      ) : (
        <>
          <p
            className="mt-3 rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs font-medium text-ink tabular-nums"
            aria-live="polite"
          >
            {selected
              ? selected.date + " · " + formatIdr(selected.value)
              : "Pilih batang untuk melihat nilai persis."}
          </p>
          <div
            className="mt-2 max-w-full overflow-x-auto"
            role="region"
            aria-label={title + " per periode"}
            tabIndex={0}
          >
            <div
              className="grid items-end gap-1"
              style={{
                gridTemplateColumns: `repeat(${series.length}, minmax(1.15rem, 1fr))`,
                minWidth: `${series.length * 1.15}rem`,
              }}
            >
              {series.map((point, index) => {
                const label =
                  granularity === "day"
                    ? point.date.slice(8)
                    : point.date.slice(5, 7);
                return (
                  <button
                    key={point.date}
                    type="button"
                    aria-label={point.date + " · " + formatIdr(point.value)}
                    aria-pressed={selected?.date === point.date}
                    title={point.date + " · " + formatIdr(point.value)}
                    onClick={() => setSelected(point)}
                    onFocus={() => setSelected(point)}
                    onPointerEnter={() => setSelected(point)}
                    className="group flex min-w-0 flex-col rounded-sm text-xs text-muted focus-visible:outline-2 focus-visible:outline-link"
                  >
                    <span
                      className="flex h-28 w-full items-end border-b border-line px-1"
                      aria-hidden="true"
                    >
                      <span
                        className="mx-auto block w-full max-w-18 rounded-t-sm bg-primary group-aria-pressed:bg-link group-hover:opacity-75"
                        style={{
                          height: `${(Number(point.value) / maximum) * 100}%`,
                        }}
                      />
                    </span>
                    <span className="w-full pt-1" aria-hidden="true">
                      {series.length <= 14 ||
                      index === 0 ||
                      (index + 1) % 5 === 0 ||
                      index === series.length - 1
                        ? label
                        : "\u00a0"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function Finance({ summary }: { summary: NonNullable<Data["financial"]> }) {
  const { purchase, sales, trend } = summary;
  const items: Metric[] = [];
  if (purchase)
    items.push(
      ["Diterima dari pembelian", formatIdr(purchase.receivedValue), "primary"],
      ["Pesanan pembelian terkonfirmasi", formatIdr(purchase.orderValue)],
      [
        "Sisa komitmen pembelian",
        formatIdr(purchase.outstandingValue),
        "warning",
      ],
    );
  if (sales)
    items.push(
      ["Dikeluarkan untuk penjualan", formatIdr(sales.issuedValue), "primary"],
      ["Pesanan penjualan terkonfirmasi", formatIdr(sales.orderValue)],
      ["Sisa komitmen penjualan", formatIdr(sales.outstandingValue), "warning"],
    );
  return (
    <section className={panelClass} aria-label="Aktivitas transaksi">
      <h2 className="text-lg font-semibold">Aktivitas transaksi</h2>
      <p className="mb-4 mt-1 text-sm text-muted">
        {summary.period.startDate} – {summary.period.endDate} ·{" "}
        {summary.timezone}. Sisa komitmen memakai snapshot saat ini.
      </p>
      <Metrics items={items} />
      <div
        className={[
          "mt-5 grid min-w-0 grid-cols-1 gap-4",
          trend.purchase && trend.sales ? "xl:grid-cols-2" : "",
        ].join(" ")}
      >
        {trend.purchase && (
          <Trend
            key={"purchase" + summary.period.startDate + summary.period.endDate}
            title="Tren penerimaan pembelian"
            granularity={trend.granularity}
            series={trend.purchase}
          />
        )}
        {trend.sales && (
          <Trend
            key={"sales" + summary.period.startDate + summary.period.endDate}
            title="Tren pengeluaran penjualan"
            granularity={trend.granularity}
            series={trend.sales}
          />
        )}
      </div>
      {(trend.purchaseOrders || trend.salesOrders) && (
        <div className="mt-5 border-t border-line pt-5">
          <h3 className="font-semibold">Tren berdasarkan tanggal pesanan</h3>
          <p className="mb-3 mt-1 text-sm text-muted">
            Nilai pesanan terkonfirmasi dikelompokkan menurut tanggal pesanan.
          </p>
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            {trend.purchaseOrders && (
              <Trend
                key={
                  "purchase-order" +
                  summary.period.startDate +
                  summary.period.endDate
                }
                title="Tren pesanan pembelian"
                granularity={trend.granularity}
                series={trend.purchaseOrders}
                empty="Tidak ada pesanan pembelian terkonfirmasi pada periode ini."
              />
            )}
            {trend.salesOrders && (
              <Trend
                key={
                  "sales-order" +
                  summary.period.startDate +
                  summary.period.endDate
                }
                title="Tren pesanan penjualan"
                granularity={trend.granularity}
                series={trend.salesOrders}
                empty="Tidak ada pesanan penjualan terkonfirmasi pada periode ini."
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function ReportPreview({
  dataset,
  rows,
  timezone,
}: {
  dataset: "inventory" | "low-stock" | "movements";
  rows: Balance[] | LowStock[] | Movement[];
  timezone: string;
}) {
  return (
    <section className={panelClass}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{reports[dataset].label}</h2>
        <Link
          to={reportPath(dataset)}
          className="text-sm font-medium text-link hover:underline"
        >
          Buka laporan
        </Link>
      </div>
      <ReportTable dataset={dataset} rows={rows} timezone={timezone} />
    </section>
  );
}

export function Dashboard({
  user,
  organization,
}: {
  user: User;
  organization?: string;
}) {
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void request<Data>("/dashboard" + (query ? "?" + query : ""), {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [query, retry]);

  function reload() {
    setData(undefined);
    setError("");
    setRetry((value) => value + 1);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value) params.set(key, value);
    }
    setQuery(params.toString());
    reload();
  }

  const summary: Metric[] = data
    ? [
        ["Produk aktif", data.activeProducts],
        [
          "Produk stok rendah",
          data.lowStock.total,
          data.lowStock.total ? "warning" : undefined,
        ],
      ]
    : [];
  if (data?.activeWarehouses !== undefined)
    summary.push(["Gudang aktif", data.activeWarehouses]);
  if (data?.openPurchaseOrders !== undefined)
    summary.push(["Pesanan pembelian terbuka", data.openPurchaseOrders]);
  if (data?.openSalesOrders !== undefined)
    summary.push(["Pesanan penjualan terbuka", data.openSalesOrders]);
  return (
    <>
      <PageHeader
        title="Dashboard"
        description={[organization, roleLabel(user.role)]
          .filter(Boolean)
          .join(" · ")}
      />
      <div className="grid min-w-0 grid-cols-1 gap-5">
        <p className="break-words text-sm text-muted">Halo, {user.name}</p>
        {canReadFinance(user.role) && (
          <form
            onSubmit={apply}
            className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-panel p-4"
          >
            <label className="grid gap-1.5 text-sm font-medium">
              Periode dari
              <input name="startDate" type="date" className={fieldClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Periode sampai
              <input name="endDate" type="date" className={fieldClass} />
            </label>
            <Button type="submit">Terapkan periode</Button>
          </form>
        )}
        {error ? (
          <div className={panelClass}>
            <p role="alert" className="mb-3 text-sm text-danger">
              {error}
            </p>
            <Button type="button" variant="outline" onClick={reload}>
              Coba lagi
            </Button>
          </div>
        ) : !data ? (
          <p role="status" className="text-sm text-muted">
            Memuat dashboard…
          </p>
        ) : (
          <>
            <section aria-label="Ringkasan operasional">
              <Metrics items={summary} />
            </section>
            {data.financial && <Finance summary={data.financial} />}
            {data.pending && (
              <section className={panelClass}>
                <h2 className="mb-3 text-lg font-semibold">
                  Dokumen menunggu posting
                </h2>
                <Metrics
                  items={[
                    ["Penyesuaian stok", data.pending.adjustments],
                    ["Transfer gudang", data.pending.transfers],
                    ["Penerimaan pembelian", data.pending.receipts],
                    ["Pengeluaran penjualan", data.pending.issues],
                  ]}
                />
              </section>
            )}
            <ReportPreview
              dataset="low-stock"
              rows={data.lowStock.items}
              timezone={data.timezone}
            />
            {data.movements && (
              <ReportPreview
                dataset="movements"
                rows={data.movements}
                timezone={data.timezone}
              />
            )}
            {data.availability && (
              <ReportPreview
                dataset="inventory"
                rows={data.availability}
                timezone={data.timezone}
              />
            )}
            <section className={panelClass}>
              <h2 className="text-lg font-semibold">Dokumen terbaru</h2>
              {!data.recent.length ? (
                <p className="mt-3 text-sm text-muted">Belum ada dokumen.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {data.recent.map((row) => (
                    <li key={row.dataset + row.id} className="py-3 text-sm">
                      <Link
                        to={reports[row.dataset].path(row.id)}
                        className="break-all font-medium text-link hover:underline"
                      >
                        {row.number}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                        <span>
                          {row.party.name} · {row.warehouse.name}
                        </span>
                        <StatusTag
                          status={row.status}
                          label={statusLabel(row.dataset, row.status)}
                        />
                        <span>{time(row.createdAt, data.timezone)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <ApiStatus />
          <ApiStatus readiness />
        </div>
      </div>
    </>
  );
}
