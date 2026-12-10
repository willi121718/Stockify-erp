import { useEffect, useState, type FormEvent } from "react";
import { NavLink, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import {
  formError,
  request,
  requestFile,
  type Role,
} from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { ReferenceSelect } from "@/features/master/ReferenceSelect";
import type { Reference } from "@/features/master/resources";
import { PageHeader, RouteState } from "@/features/shell/States";
import {
  canReadReport,
  datasetNames,
  isOrder,
  movementLabels,
  reportPath,
  reports,
  type Dataset,
  type ReportRow,
} from "./model";
import { ReportTable } from "./ReportTable";

type Result = {
  items: ReportRow[];
  total: number;
  page: number;
  pageSize: number;
  timezone: string;
};
const descriptions = {
  inventory: "Saldo terkini per produk dan gudang.",
  "low-stock":
    "Produk aktif dengan saldo total seluruh gudang di bawah minimum. Produk tanpa saldo dihitung nol.",
  movements:
    "Mutasi terposting dengan saldo sebelum dan sesudah serta tautan ke dokumen sumber.",
  "purchase-orders":
    "Pesanan pembelian dan jumlah baris yang sudah diterima lengkap.",
  "goods-receipts":
    "Penerimaan pembelian dan kuantitas per produk. Filter tanggal memakai waktu posting.",
  "sales-orders":
    "Pesanan penjualan dan jumlah baris yang sudah dikeluarkan lengkap.",
  "goods-issues":
    "Pengeluaran penjualan dan kuantitas per produk. Filter tanggal memakai waktu posting.",
};

function Report({ dataset, role }: { dataset: Dataset; role: Role }) {
  const [filters, setFilters] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [warehouse, setWarehouse] = useState<Reference>();
  const [product, setProduct] = useState<Reference>();
  const [party, setParty] = useState<Reference>();
  const spec = reports[dataset];
  const isDocument = "statuses" in spec;
  const movement = dataset === "movements";
  const order = isDocument && isOrder(dataset);
  const dateLabel = order ? "Tanggal pesanan" : "Tanggal posting";
  const base = "/reports/" + dataset;

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams(filters);
    query.set("page", String(page));
    void request<Result>(base + "?" + query, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [base, filters, page, retry]);

  function reload(nextPage: number) {
    setResult(undefined);
    setError("");
    setExportError("");
    setPage(nextPage);
    setRetry((value) => value + 1);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim())
        query.set(key, value.trim());
    }
    setFilters(query.toString());
    reload(1);
  }

  async function download() {
    setExporting(true);
    setExportError("");
    try {
      const blob = await requestFile(base + "/export?" + filters);
      const url = URL.createObjectURL(blob);
      const anchor = Object.assign(document.createElement("a"), {
        href: url,
        download: "stockify-" + dataset + ".csv",
      });
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setExportError(formError(failure));
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className={panelClass}>
      <h2 className="text-lg font-semibold">{spec.label}</h2>
      <p className="mt-1 text-sm text-muted">{descriptions[dataset]}</p>
      <form onSubmit={apply} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <label className="grid content-start gap-1.5 text-sm font-medium">
            Pencarian
            <input
              name="search"
              type="search"
              maxLength={100}
              className={fieldClass}
              placeholder={
                isDocument ? "Nomor dokumen atau mitra" : "SKU atau nama produk"
              }
            />
          </label>
          {dataset !== "low-stock" && (
            <ReferenceSelect
              resource="warehouses"
              label="Gudang"
              name="warehouseId"
              selected={warehouse}
              onSelect={setWarehouse}
              filter
            />
          )}
          {!isDocument && (
            <ReferenceSelect
              resource="products"
              label="Produk"
              name="productId"
              selected={product}
              onSelect={setProduct}
              filter
            />
          )}
          {isDocument && (
            <>
              {role !== "WAREHOUSE" && role !== "MANAGER" && (
                <ReferenceSelect
                  resource={spec.party}
                  label={spec.party === "suppliers" ? "Pemasok" : "Pelanggan"}
                  name="partyId"
                  selected={party}
                  onSelect={setParty}
                  filter
                />
              )}
              <label className="grid content-start gap-1.5 text-sm font-medium">
                Status
                <select name="status" className={fieldClass}>
                  <option value="">Semua status</option>
                  {Object.entries(spec.statuses).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {movement && (
            <>
              <label className="grid content-start gap-1.5 text-sm font-medium">
                Arah mutasi
                <select name="movementType" className={fieldClass}>
                  <option value="">Semua arah</option>
                  <option value="INCREASE">Masuk</option>
                  <option value="DECREASE">Keluar</option>
                </select>
              </label>
              <label className="grid content-start gap-1.5 text-sm font-medium">
                Tipe dokumen sumber
                <select name="referenceType" className={fieldClass}>
                  <option value="">Semua sumber</option>
                  {Object.entries(movementLabels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {(isDocument || movement) && (
            <>
              <label className="grid content-start gap-1.5 text-sm font-medium">
                {dateLabel} dari
                <input name="startDate" type="date" className={fieldClass} />
              </label>
              <label className="grid content-start gap-1.5 text-sm font-medium">
                {dateLabel} sampai
                <input name="endDate" type="date" className={fieldClass} />
              </label>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">Terapkan filter</Button>
          <Button
            type="button"
            variant="outline"
            disabled={!result || exporting}
            onClick={() => void download()}
          >
            {exporting ? "Menyiapkan CSV…" : "Unduh CSV"}
          </Button>
        </div>
      </form>
      {exportError && (
        <p className="mt-4 text-sm text-danger" role="alert">
          {exportError}
        </p>
      )}
      {error ? (
        <div className="mt-5 space-y-2">
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
          <Button type="button" variant="outline" onClick={() => reload(page)}>
            Coba lagi
          </Button>
        </div>
      ) : result ? (
        <div className="mt-6">
          <p role="status" className="mb-3 text-sm text-muted">
            {result.total.toLocaleString("id-ID")} hasil
            {(isDocument || movement) && " · " + result.timezone}
          </p>
          <ReportTable
            dataset={dataset}
            rows={result.items}
            timezone={result.timezone}
            financial={role !== "WAREHOUSE"}
          />
          {result.total > result.pageSize && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={page <= 1}
                onClick={() => reload(page - 1)}
              >
                Sebelumnya
              </Button>
              <span className="text-sm">
                Halaman {page} dari {Math.ceil(result.total / result.pageSize)}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={page * result.pageSize >= result.total}
                onClick={() => reload(page + 1)}
              >
                Berikutnya
              </Button>
            </div>
          )}
        </div>
      ) : (
        <p role="status" className="mt-5 text-sm text-muted">
          Memuat laporan…
        </p>
      )}
    </section>
  );
}

export function ReportsPage({ role }: { role: Role }) {
  const { dataset = "inventory" } = useParams();
  const selected = datasetNames.find((name) => name === dataset);
  if (!selected) return <RouteState type="missing" />;
  if (!canReadReport(role, selected)) return <RouteState type="forbidden" />;
  return (
    <>
      <PageHeader title="Laporan operasional" />
      <nav aria-label="Jenis laporan" className="mb-5 flex flex-wrap gap-2">
        {datasetNames
          .filter((name) => canReadReport(role, name))
          .map((name) => (
            <NavLink
              key={name}
              to={reportPath(name)}
              aria-current={name === selected ? "page" : undefined}
              className={`rounded-md border px-3 py-2 text-sm font-medium ${name === selected ? "border-link text-link" : "border-line text-muted hover:text-foreground"}`}
            >
              {reports[name].label}
            </NavLink>
          ))}
      </nav>
      <Report key={selected + role} dataset={selected} role={role} />
    </>
  );
}
