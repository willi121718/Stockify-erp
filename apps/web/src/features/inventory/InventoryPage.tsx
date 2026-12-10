import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { formError, request, type Role } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { PageHeader } from "@/features/shell/States";
import { ReferenceSelect } from "@/features/master/ReferenceSelect";
import type { MasterList, Reference } from "@/features/master/resources";
import { canReadOperations, operations } from "./operation-types";
import { issuePath } from "@/features/sales/model";
import { receiptPath } from "@/features/purchasing/model";

type InventoryRow = {
  id: string;
  warehouse: { name: string };
  product: { sku: string; name: string; unit: { code: string } };
};
type Balance = InventoryRow & { quantityOnHand: string };
type Movement = InventoryRow & {
  quantityDelta: string;
  quantityBefore: string;
  quantityAfter: string;
  movementType: "INCREASE" | "DECREASE";
  createdAt: string;
  postingSequence: number;
  operationId: string;
  referenceType: string | null;
  referenceId: string | null;
  referenceLine: string | null;
  actor: { name: string };
};
const formatDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});
const quantity = (value: string) => value.replace(".", ",");

function movementDirection(row: Movement) {
  if (row.referenceType === "SALES_ISSUE") return "Pengeluaran penjualan";
  if (row.referenceType === "PURCHASE_RECEIPT") return "Penerimaan pembelian";
  const increase = row.movementType === "INCREASE";
  if (row.referenceType === "OPENING_STOCK") return "Stok awal";
  if (row.referenceType === "STOCK_ADJUSTMENT")
    return increase ? "Penyesuaian masuk" : "Penyesuaian keluar";
  if (row.referenceType === "STOCK_TRANSFER")
    return increase ? "Transfer masuk" : "Transfer keluar";
  return increase ? "Masuk" : "Keluar";
}

function MovementReference({ row }: { row: Movement }) {
  if (row.referenceType === "PURCHASE_RECEIPT" && row.referenceId) {
    return (
      <Link
        className="block break-all text-xs text-link hover:underline"
        to={receiptPath(row.referenceId)}
      >
        {"GR-" + row.referenceId.toUpperCase()}
      </Link>
    );
  }
  if (row.referenceType === "SALES_ISSUE" && row.referenceId) {
    return (
      <Link
        className="block break-all text-xs text-link hover:underline"
        to={issuePath(row.referenceId)}
      >
        {"GI-" + row.referenceId.toUpperCase()}
      </Link>
    );
  }
  const operation = operations.find((item) => item.type === row.referenceType);
  if (operation && row.referenceId) {
    return (
      <Link
        className="block break-all text-xs text-link hover:underline"
        to={operation.path + "/" + row.referenceId}
      >
        {operation.label} · {row.referenceId}
      </Link>
    );
  }
  return (
    <span className="block break-all text-xs text-muted">
      {[row.referenceType, row.referenceId, row.referenceLine]
        .filter(Boolean)
        .join(" · ") || row.operationId}
    </span>
  );
}

function InventoryTable({
  rows,
  movements,
}: {
  rows: (Balance | Movement)[];
  movements: boolean;
}) {
  const titles = movements
    ? [
        "SKU / Produk",
        "Gudang",
        "Tipe / Selisih",
        "Sebelum / Sesudah",
        "Waktu / Referensi",
        "Pelaku",
      ]
    : ["SKU", "Produk", "Gudang", "Stok tersedia", "Satuan"];
  return (
    <div
      className="overflow-x-auto"
      role="region"
      aria-label={
        movements ? "Tabel pergerakan stok" : "Tabel saldo persediaan"
      }
      tabIndex={0}
    >
      <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-3">
        <thead className="bg-background text-muted">
          <tr>
            {titles.map((title) => (
              <th
                key={title}
                scope="col"
                className={`px-3 py-2.5 ${!movements && (title === "SKU" || title === "Satuan") ? "hidden whitespace-nowrap sm:table-cell" : ""}`}
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) =>
            "quantityOnHand" in row ? (
              <tr key={row.id}>
                <td className="hidden font-medium whitespace-nowrap sm:table-cell">
                  {row.product.sku}
                </td>
                <td className="min-w-24 sm:min-w-32">
                  {row.product.name}
                  <span className="block break-all text-xs text-muted sm:hidden">
                    {row.product.sku}
                  </span>
                </td>
                <td className="min-w-20 sm:min-w-32">{row.warehouse.name}</td>
                <td className="font-medium tabular-nums">
                  {quantity(row.quantityOnHand)}
                  <span className="block break-all text-xs font-normal text-muted sm:hidden">
                    {row.product.unit.code}
                  </span>
                </td>
                <td className="hidden sm:table-cell">
                  {row.product.unit.code}
                </td>
              </tr>
            ) : (
              <tr key={row.id}>
                <td className="min-w-36">
                  <strong className="block">{row.product.sku}</strong>
                  {row.product.name}
                </td>
                <td>{row.warehouse.name}</td>
                <td className="whitespace-nowrap">
                  {movementDirection(row)} · {quantity(row.quantityDelta)}{" "}
                  {row.product.unit.code}
                </td>
                <td className="whitespace-nowrap">
                  {quantity(row.quantityBefore)} / {quantity(row.quantityAfter)}
                </td>
                <td className="min-w-40">
                  <time dateTime={row.createdAt}>
                    {formatDate.format(new Date(row.createdAt))} WIB
                  </time>
                  <span className="block text-xs text-muted">
                    Urutan {row.postingSequence}
                  </span>
                  <MovementReference row={row} />
                </td>
                <td>{row.actor.name}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

export function InventoryPage({
  role,
  history = false,
  referenceId,
  referenceType,
}: {
  role: Role;
  history?: boolean;
  referenceId?: string;
  referenceType?: string;
}) {
  const canReadMovements = canReadOperations(role);
  const [movements, setMovements] = useState(false);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [warehouse, setWarehouse] = useState<Reference>();
  const [movementType, setMovementType] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [reload, setReload] = useState(0);
  const [list, setList] = useState<MasterList<Balance | Movement>>();
  const [error, setError] = useState("");
  const warehouseId = warehouse?.id;
  const viewMovements = canReadMovements && (history || movements);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      search,
    });
    if (warehouseId) query.set("warehouseId", warehouseId);
    if (viewMovements && movementType) query.set("movementType", movementType);
    if (viewMovements && referenceId) query.set("referenceId", referenceId);
    if (viewMovements && referenceType)
      query.set("referenceType", referenceType);
    setList(undefined);
    setError("");
    void request<MasterList<Balance | Movement>>(
      `/inventory/${viewMovements ? "movements" : "balances"}?${query}`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        const last = Math.max(1, Math.ceil(result.total / pageSize));
        if (page > last) setPage(last);
        else setList(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [
    movementType,
    page,
    pageSize,
    referenceId,
    referenceType,
    reload,
    search,
    viewMovements,
    warehouseId,
  ]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(draft.trim());
    setPage(1);
  }

  return (
    <>
      <PageHeader
        title={history ? "Riwayat Stok" : "Inventaris"}
        description={
          history ? undefined : "Lihat saldo persediaan per produk dan gudang."
        }
      />
      {history && referenceId && (
        <Link
          className="mb-4 inline-block text-sm text-link hover:underline"
          to="/riwayat-stok"
        >
          Lihat semua pergerakan
        </Link>
      )}
      {!history && canReadMovements && (
        <div
          className="mb-4 flex flex-wrap gap-2"
          role="group"
          aria-label="Tampilan inventaris"
        >
          <Button
            type="button"
            variant={viewMovements ? "outline" : "default"}
            aria-pressed={!viewMovements}
            onClick={() => {
              setMovements(false);
              setPage(1);
            }}
          >
            Saldo persediaan
          </Button>
          <Button
            type="button"
            variant={viewMovements ? "default" : "outline"}
            aria-pressed={viewMovements}
            onClick={() => {
              setMovements(true);
              setPage(1);
            }}
          >
            Pergerakan stok
          </Button>
        </div>
      )}
      <section className={panelClass}>
        <div className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <form className="flex items-end gap-2" onSubmit={submit}>
            <label className="min-w-0 flex-1 space-y-1 text-sm font-medium">
              Pencarian
              <input
                className={fieldClass}
                type="search"
                maxLength={100}
                placeholder="SKU atau nama produk"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </label>
            <Button variant="outline" type="submit">
              Cari
            </Button>
          </form>
          <ReferenceSelect
            resource="warehouses"
            label="Filter gudang"
            name="warehouseFilter"
            selected={warehouse}
            onSelect={(item) => {
              setWarehouse(item);
              setPage(1);
            }}
            filter
          />
          {viewMovements && (
            <label className="space-y-1 text-sm font-medium">
              Tipe pergerakan
              <select
                className={fieldClass}
                value={movementType}
                onChange={(event) => {
                  setMovementType(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua tipe</option>
                <option value="INCREASE">Masuk</option>
                <option value="DECREASE">Keluar</option>
              </select>
            </label>
          )}
        </div>
        {!list && !error && (
          <p role="status" className="py-4 text-sm text-muted">
            Memuat inventaris…
          </p>
        )}
        {error && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
            <Button
              variant="outline"
              type="button"
              onClick={() => setReload((count) => count + 1)}
            >
              Muat ulang inventaris
            </Button>
          </div>
        )}
        {list?.items.length === 0 && (
          <p className="py-4 text-sm text-muted">
            {viewMovements
              ? "Belum ada pergerakan stok yang cocok."
              : "Belum ada saldo persediaan yang cocok."}
          </p>
        )}
        {!!list?.items.length && (
          <InventoryTable rows={list.items} movements={viewMovements} />
        )}
        {list && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-sm text-muted">
              Halaman {page} dari{" "}
              {Math.max(1, Math.ceil(list.total / pageSize))} · {list.total}{" "}
              data
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm">
                Per halaman{" "}
                <select
                  className="rounded-md border border-line bg-panel px-2 py-1"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                >
                  {[5, 20, 50].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                variant="outline"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                type="button"
                disabled={page * pageSize >= list.total}
                onClick={() => setPage(page + 1)}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

export function StockHistoryPage({ role }: { role: Role }) {
  const [query] = useSearchParams();
  const id = query.get("referenceId") ?? undefined;
  const type = query.get("referenceType") ?? undefined;
  return (
    <InventoryPage
      key={String(id) + ":" + String(type)}
      role={role}
      history
      referenceId={id}
      referenceType={type}
    />
  );
}
