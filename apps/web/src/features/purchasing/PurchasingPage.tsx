import { useEffect, useState, type FormEvent } from "react";
import { StatusTag } from "@/features/shell/StatusTag";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import { Button } from "@/components/ui/button";
import { formError, request, send, type Role } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { ReferenceSelect } from "@/features/master/ReferenceSelect";
import {
  formatIdr,
  type MasterList,
  type Reference,
} from "@/features/master/resources";
import { PageHeader, RouteState } from "@/features/shell/States";
import { OrderEditor, ReceiptEditor } from "./Editors";
import {
  canEditOrders,
  canEditReceipts,
  decimalLabel,
  displayTime,
  ordersPath,
  receiptsPath,
  orderPath,
  receiptPath,
  orderStatuses,
  receiptStatuses,
  type Order,
  type OrderDetail,
  type Receipt,
  type ReceiptDetail,
} from "./model";

type Kind = "orders" | "receipts";
type Action = "confirm" | "post" | "cancel";
const apiPath = (kind: Kind) => "/purchasing/" + kind;
const linkClass = "font-medium text-link hover:underline";
const label = (item: Order | Receipt) =>
  "orderDate" in item
    ? orderStatuses[item.status]
    : receiptStatuses[item.status];
const isReceivable = (order: Order) =>
  order.status === "CONFIRMED" || order.status === "PARTIALLY_RECEIVED";

function Retry({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
      <Button variant="outline" onClick={onRetry}>
        Muat ulang
      </Button>
    </div>
  );
}

function Tabs() {
  return (
    <nav aria-label="Navigasi pembelian" className="mb-5 flex flex-wrap gap-2">
      {[
        [ordersPath, "Pesanan Pembelian"],
        [receiptsPath, "Penerimaan Barang"],
      ].map(([to, title]) => (
        <NavLink
          key={to}
          to={to}
          end={to === ordersPath}
          className={({ isActive }) =>
            "rounded-md border border-line px-3 py-2 text-sm font-medium " +
            (isActive ? "bg-accent text-link" : "bg-panel text-ink")
          }
        >
          {title}
        </NavLink>
      ))}
    </nav>
  );
}

function DocumentList({ kind, role }: { kind: Kind; role: Role }) {
  const orders = kind === "orders";
  const [draft, setDraft] = useState(false);
  const [warehouse, setWarehouse] = useState<Reference>();
  const [supplier, setSupplier] = useState<Reference>();
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [reload, setReload] = useState(0);
  const [list, setList] = useState<MasterList<Order | Receipt>>();
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams(applied);
    query.set("page", String(page));
    query.set("pageSize", String(size));
    setList(undefined);
    setError("");
    void request<MasterList<Order | Receipt>>(apiPath(kind) + "?" + query, {
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        const last = Math.max(1, Math.ceil(result.total / size));
        if (page > last) setPage(last);
        else setList(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [applied, kind, page, reload, size]);

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value) params.set(key, value);
    }
    if (warehouse) params.set("warehouseId", warehouse.id);
    if (supplier) params.set("supplierId", supplier.id);
    params.delete("warehouse");
    params.delete("supplier");
    setPage(1);
    setApplied(params.toString());
  }

  const last = Math.max(1, Math.ceil((list?.total ?? 0) / size));
  return (
    <>
      <PageHeader title={orders ? "Pesanan Pembelian" : "Penerimaan Barang"} />
      <Tabs />
      {orders && canEditOrders(role) && !draft && (
        <Button className="mb-4" onClick={() => setDraft(true)}>
          Buat draf PO
        </Button>
      )}
      {!orders && canEditReceipts(role) && (
        <Link
          className={"mb-4 inline-block text-sm " + linkClass}
          to={ordersPath}
        >
          Pilih PO untuk penerimaan
        </Link>
      )}
      {orders && draft ? (
        <OrderEditor
          close={() => setDraft(false)}
          saved={(item) => void navigate(orderPath(item.id))}
        />
      ) : (
        <section className={panelClass}>
          <form
            className="mb-5 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3"
            onSubmit={filter}
          >
            <label className="min-w-0 text-sm">
              Pencarian{" "}
              <input
                className={fieldClass}
                type="search"
                name="search"
                maxLength={100}
                placeholder="Nomor dokumen atau pemasok"
              />
            </label>
            <label className="text-sm">
              Status
              <select className={fieldClass} name="status" defaultValue="all">
                <option value="all">Semua status</option>
                {Object.entries(orders ? orderStatuses : receiptStatuses).map(
                  ([value, title]) => (
                    <option key={value} value={value}>
                      {title}
                    </option>
                  ),
                )}
              </select>
            </label>
            <ReferenceSelect
              resource="warehouses"
              label="Filter gudang"
              name="warehouse"
              filter
              selected={warehouse}
              onSelect={setWarehouse}
            />
            {canEditOrders(role) && (
              <ReferenceSelect
                resource="suppliers"
                label="Filter pemasok"
                name="supplier"
                filter
                selected={supplier}
                onSelect={setSupplier}
              />
            )}
            <label className="text-sm">
              Dari tanggal{" "}
              <input className={fieldClass} type="date" name="dateFrom" />
            </label>
            <label className="text-sm">
              Sampai tanggal{" "}
              <input className={fieldClass} type="date" name="dateTo" />
            </label>
            <div>
              <Button type="submit" variant="outline">
                Terapkan filter
              </Button>
            </div>
          </form>
          {!list && !error && (
            <p role="status" className="text-sm text-muted">
              Memuat dokumen…
            </p>
          )}
          {error && (
            <Retry
              error={error}
              onRetry={() => setReload((value) => value + 1)}
            />
          )}
          {list?.items.length === 0 && (
            <p className="text-sm text-muted">Belum ada dokumen yang cocok.</p>
          )}
          {!!list?.items.length && (
            <ul className="divide-y divide-line">
              {list.items.map((row) => {
                const order = "orderDate" in row;
                const party = order ? row : row.order;
                return (
                  <li
                    key={row.id}
                    className="grid gap-2 py-3 text-sm sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]"
                  >
                    <div className="min-w-0">
                      <Link
                        className={"break-all " + linkClass}
                        to={order ? orderPath(row.id) : receiptPath(row.id)}
                      >
                        {row.number}
                      </Link>
                      {!order && (
                        <p className="break-all text-xs text-muted">
                          {row.order.number}
                        </p>
                      )}
                    </div>
                    <div>
                      {party.supplier.name}
                      <p className="text-xs text-muted">
                        {party.warehouse.name}
                      </p>
                    </div>
                    <div>
                      {order ? row.orderDate : displayTime(row.createdAt)}
                      <StatusTag status={row.status} label={label(row)} />
                    </div>
                    {order && row.totalAmount !== undefined && (
                      <p className="font-semibold">
                        {formatIdr(row.totalAmount)}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {list && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-sm text-muted">
                Halaman {page} dari {last} · {list.total} data
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-sm">
                  Per halaman{" "}
                  <select
                    className="rounded-md border border-line bg-panel p-1"
                    value={size}
                    onChange={(event) => {
                      setSize(Number(event.target.value));
                      setPage(1);
                    }}
                  >
                    {[5, 20, 50].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  disabled={page >= last}
                  onClick={() => setPage(page + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}

function DetailActions({
  kind,
  item,
  role,
  busy,
  submit,
  edit,
}: {
  kind: Kind;
  item: OrderDetail | ReceiptDetail;
  role: Role;
  busy: boolean;
  submit: (action: Action) => Promise<void>;
  edit: () => void;
}) {
  const [confirmation, setConfirmation] = useState<Action>();
  const orders = kind === "orders";
  if (!(orders ? canEditOrders(role) : canEditReceipts(role))) return null;
  if (item.status !== "DRAFT" && !(orders && item.status === "CONFIRMED"))
    return null;
  const copy: Record<Action, string> = {
    confirm: "Konfirmasi PO",
    post: "Posting penerimaan",
    cancel: "Batalkan dokumen",
  };
  return (
    <div className="mt-5 space-y-3">
      {confirmation ? (
        <div className="space-y-2 rounded-md border border-line p-3">
          <p className="text-sm">
            {confirmation === "post"
              ? "Posting mencatat stok masuk dan memperbarui pemenuhan PO."
              : confirmation === "confirm"
                ? "Konfirmasi mengunci isi pesanan pembelian."
                : "Batalkan dokumen ini?"}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() =>
                void submit(confirmation).finally(() =>
                  setConfirmation(undefined),
                )
              }
            >
              Lanjutkan {copy[confirmation].toLowerCase()}
            </Button>
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => setConfirmation(undefined)}
            >
              Kembali
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {item.status === "DRAFT" && (
            <>
              <Button
                disabled={busy}
                onClick={() => setConfirmation(orders ? "confirm" : "post")}
              >
                {orders ? copy.confirm : copy.post}
              </Button>
              <Button disabled={busy} variant="outline" onClick={edit}>
                Edit draf
              </Button>
            </>
          )}
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => setConfirmation("cancel")}
          >
            {copy.cancel}
          </Button>
        </div>
      )}
    </div>
  );
}

function DocumentContents({
  item,
  role,
}: {
  item: OrderDetail | ReceiptDetail;
  role: Role;
}) {
  const order = "orderDate" in item;
  const party = order ? item : item.order;
  return (
    <>
      <h2 className="text-lg font-semibold">Detail dokumen</h2>
      <p className="break-all text-sm text-muted">{item.number}</p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
        <div>
          <dt className="text-muted">Status</dt>
          <dd>
            <StatusTag status={item.status} label={label(item)} />
          </dd>
        </div>
        <div>
          <dt className="text-muted">Pemasok</dt>
          <dd>{party.supplier.name}</dd>
        </div>
        <div>
          <dt className="text-muted">Gudang tujuan</dt>
          <dd>{party.warehouse.name}</dd>
        </div>
        <div>
          <dt className="text-muted">Dibuat oleh</dt>
          <dd>
            {item.creator.name} · {displayTime(item.createdAt)}
          </dd>
        </div>
        {order && (
          <div>
            <dt className="text-muted">Tanggal pesanan</dt>
            <dd>{item.orderDate}</dd>
          </div>
        )}
        {order && item.expectedDeliveryDate && (
          <div>
            <dt className="text-muted">Perkiraan tiba</dt>
            <dd>{item.expectedDeliveryDate}</dd>
          </div>
        )}
        {order && item.confirmedAt && (
          <div>
            <dt className="text-muted">Dikonfirmasi oleh</dt>
            <dd>
              {item.confirmer?.name} · {displayTime(item.confirmedAt)}
            </dd>
          </div>
        )}
        {!order && (
          <div>
            <dt className="text-muted">Pesanan pembelian</dt>
            <dd>
              <Link
                className={"break-all " + linkClass}
                to={orderPath(item.order.id)}
              >
                {item.order.number}
              </Link>
            </dd>
          </div>
        )}
        {!order && item.deliveryRef && (
          <div>
            <dt className="text-muted">Referensi surat jalan</dt>
            <dd className="break-words">{item.deliveryRef}</dd>
          </div>
        )}
        {!order && item.postedAt && (
          <div>
            <dt className="text-muted">Diposting oleh</dt>
            <dd>
              {item.poster?.name} · {displayTime(item.postedAt)}
            </dd>
          </div>
        )}
        {item.cancelledAt && (
          <div>
            <dt className="text-muted">Dibatalkan oleh</dt>
            <dd>
              {item.canceller?.name} · {displayTime(item.cancelledAt)}
            </dd>
          </div>
        )}
        {item.notes && (
          <div>
            <dt className="text-muted">Catatan</dt>
            <dd className="break-words">{item.notes}</dd>
          </div>
        )}
      </dl>
      <ul
        aria-label="Baris produk"
        className="mt-5 divide-y divide-line border-y border-line"
      >
        {item.items.map((line) => (
          <li
            key={line.product.id}
            className="grid gap-2 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_2fr]"
          >
            <div className="min-w-0">
              <p className="font-medium">{line.product.name}</p>
              <p className="break-all text-xs text-muted">
                {line.product.sku} · {line.unitCode}
              </p>
            </div>
            <div>
              <dl className="grid grid-cols-3 gap-2">
                {"orderedQuantity" in line && (
                  <div>
                    <dt className="text-muted">Dipesan</dt>
                    <dd>{decimalLabel(line.orderedQuantity)}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-muted">Diterima</dt>
                  <dd>{decimalLabel(line.receivedQuantity)}</dd>
                </div>
                {"remainingQuantity" in line && (
                  <div>
                    <dt className="text-muted">Sisa</dt>
                    <dd>{decimalLabel(line.remainingQuantity)}</dd>
                  </div>
                )}
              </dl>
              {"movement" in line && line.movement && (
                <p className="mt-1 break-all text-xs text-muted">
                  Pergerakan #{line.movement.postingSequence} ·{" "}
                  {line.movement.id}
                </p>
              )}
              {line.unitPrice !== undefined && (
                <p className="mt-1 text-xs text-muted">
                  Harga satuan {formatIdr(line.unitPrice)}
                  {"subtotal" in line && line.subtotal !== undefined && (
                    <> · Subtotal {formatIdr(line.subtotal)}</>
                  )}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {order && item.totalAmount !== undefined && (
        <p className="my-4 font-semibold">
          Total {formatIdr(item.totalAmount)}
        </p>
      )}
      {order && canEditReceipts(role) && isReceivable(item) && (
        <Link
          className={"mt-4 inline-block text-sm " + linkClass}
          to={
            receiptPath("baru") +
            "?" +
            new URLSearchParams({ orderId: item.id })
          }
        >
          Buat penerimaan
        </Link>
      )}
      {order && item.receipts.length > 0 && (
        <div className="mt-4 space-y-2">
          <h3 className="text-sm font-semibold">Penerimaan terposting</h3>
          <ul className="space-y-1 text-sm">
            {item.receipts.map((receipt) => (
              <li key={receipt.id}>
                <Link
                  className={"break-all " + linkClass}
                  to={receiptPath(receipt.id)}
                >
                  {receipt.number}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!order &&
        item.status === "POSTED" &&
        (role === "ADMIN" || role === "WAREHOUSE" || role === "MANAGER") && (
          <Link
            className={"mt-4 inline-block text-sm " + linkClass}
            to={
              "/riwayat-stok?" +
              new URLSearchParams({
                referenceType: "PURCHASE_RECEIPT",
                referenceId: item.id,
              })
            }
          >
            Lihat pergerakan stok
          </Link>
        )}
    </>
  );
}

function DocumentDetail({ kind, role }: { kind: Kind; role: Role }) {
  const { id } = useParams();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const [item, setItem] = useState<OrderDetail | ReceiptDetail>();
  const [order, setOrder] = useState<OrderDetail>();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const create = kind === "receipts" && id === "baru";
  const orderId = query.get("orderId");
  useEffect(() => {
    const controller = new AbortController();
    setItem(undefined);
    setOrder(undefined);
    setError("");
    setActionError("");
    setEditing(false);
    const signal = controller.signal;
    async function load() {
      if (create) {
        const { item: order } = await request<{ item: OrderDetail }>(
          "/purchasing/orders/" + (orderId ?? ""),
          { signal },
        );
        if (!signal.aborted) setOrder(order);
        return;
      }
      const response = await request<{ item: OrderDetail | ReceiptDetail }>(
        apiPath(kind) + "/" + id,
        { signal },
      );
      if (signal.aborted) return;
      setItem(response.item);
      if (
        "order" in response.item &&
        response.item.status === "DRAFT" &&
        canEditReceipts(role)
      ) {
        const { item: order } = await request<{ item: OrderDetail }>(
          "/purchasing/orders/" + response.item.order.id,
          { signal },
        );
        if (!signal.aborted) setOrder(order);
      }
    }
    if (!create || (orderId && canEditReceipts(role)))
      void load().catch((failure) => {
        if (!signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [create, id, kind, orderId, reload, role]);

  async function action(value: Action) {
    if (!item || busy) return;
    setBusy(true);
    setNotice("");
    setActionError("");
    try {
      const response = await send<{ item: OrderDetail | ReceiptDetail }>(
        apiPath(kind) + "/" + item.id + "/" + value,
        "POST",
        { version: item.version },
      );
      setItem(response.item);
      setNotice(
        value === "post"
          ? "Penerimaan berhasil diposting."
          : value === "confirm"
            ? "PO dikonfirmasi."
            : "Dokumen dibatalkan.",
      );
      setReload((count) => count + 1);
    } catch (failure) {
      setActionError(formError(failure));
    } finally {
      setBusy(false);
    }
  }

  if (create && !canEditReceipts(role)) return <RouteState type="forbidden" />;
  if (create && !orderId) return <RouteState type="missing" />;
  const back = kind === "orders" ? ordersPath : receiptsPath;
  return (
    <>
      <PageHeader
        title={kind === "orders" ? "Pesanan Pembelian" : "Penerimaan Barang"}
      />
      <Tabs />
      <Link className={"mb-4 inline-block text-sm " + linkClass} to={back}>
        Kembali ke daftar
      </Link>
      {notice && (
        <p className="mb-4 text-sm" role="status">
          {notice}
        </p>
      )}
      {error && (
        <Retry error={error} onRetry={() => setReload((count) => count + 1)} />
      )}
      {create
        ? order &&
          (isReceivable(order) ? (
            <ReceiptEditor
              order={order}
              saved={(doc) => void navigate(receiptPath(doc.id))}
              close={() => void navigate(orderPath(order.id))}
            />
          ) : (
            <p role="alert" className="text-sm text-danger">
              PO tidak memiliki sisa yang dapat diterima.
            </p>
          ))
        : item &&
          (editing && "orderDate" in item ? (
            <OrderEditor
              doc={item}
              close={() => setEditing(false)}
              saved={(doc) => {
                setItem(doc);
                setEditing(false);
                setNotice("Draf disimpan.");
              }}
            />
          ) : editing && "order" in item && order && isReceivable(order) ? (
            <ReceiptEditor
              doc={item}
              order={order}
              close={() => setEditing(false)}
              saved={(doc) => {
                setItem(doc);
                setEditing(false);
                setNotice("Draf disimpan.");
              }}
            />
          ) : (
            <section className={panelClass}>
              <DocumentContents item={item} role={role} />
              {actionError && (
                <div className="mt-4">
                  <Retry
                    error={actionError}
                    onRetry={() => setReload((count) => count + 1)}
                  />
                </div>
              )}
              <DetailActions
                key={item.id}
                kind={kind}
                item={item}
                role={role}
                busy={busy}
                submit={action}
                edit={() => {
                  if ("order" in item && (!order || !isReceivable(order)))
                    setActionError(
                      "Muat ulang PO dan pastikan masih ada sisa penerimaan.",
                    );
                  else setEditing(true);
                }}
              />
            </section>
          ))}
      {!(create ? order : item) && !error && (
        <p role="status" className="text-sm text-muted">
          Memuat dokumen…
        </p>
      )}
    </>
  );
}

export function PurchasingModule({ role }: { role: Role }) {
  const { pathname } = useLocation();
  return (
    <Routes>
      <Route
        index
        element={<DocumentList key="orders" kind="orders" role={role} />}
      />
      <Route
        path="pesanan/:id"
        element={<DocumentDetail key={pathname} kind="orders" role={role} />}
      />
      <Route
        path="penerimaan"
        element={<DocumentList key="receipts" kind="receipts" role={role} />}
      />
      <Route
        path="penerimaan/:id"
        element={<DocumentDetail key={pathname} kind="receipts" role={role} />}
      />
      <Route path="*" element={<RouteState type="missing" />} />
    </Routes>
  );
}
