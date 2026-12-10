import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { formError, request, send, type Role } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { ReferenceSelect } from "@/features/master/ReferenceSelect";
import type { MasterList, Reference } from "@/features/master/resources";
import { PageHeader } from "@/features/shell/States";
import { OperationEditor } from "./OperationEditor";
import {
  canWriteOperations,
  formatStock,
  statusLabels,
  stockDate,
  type DocumentDetails,
  type Operation,
  type StockDocument,
} from "./operation-types";

function locations(doc: StockDocument) {
  return (
    doc.warehouse?.name ??
    [doc.sourceWarehouse?.name, doc.destinationWarehouse?.name].join(" → ")
  );
}

function date(value: string) {
  return stockDate.format(new Date(value)) + " WIB";
}

function DocumentRows({ docs, path }: { docs: StockDocument[]; path: string }) {
  return (
    <ul className="divide-y divide-line">
      {docs.map((doc) => (
        <li
          key={doc.id}
          className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-center"
        >
          <div className="min-w-0">
            <Link
              className="font-medium text-link hover:underline break-words"
              to={path + "/" + doc.id}
            >
              {doc.reason || doc.notes || locations(doc)}
            </Link>
            <p className="break-all text-xs text-muted">{doc.id}</p>
          </div>
          <div>
            {locations(doc)}
            <p className="text-xs text-muted">{date(doc.createdAt)}</p>
          </div>
          <span className="font-medium">{statusLabels[doc.status]}</span>
        </li>
      ))}
    </ul>
  );
}

function Detail({
  doc,
  editable,
  onEdit,
  onAction,
  busy,
  actionError,
}: {
  doc: DocumentDetails;
  editable: boolean;
  onEdit: () => void;
  onAction: (action: "post" | "cancel") => Promise<void>;
  busy: boolean;
  actionError: string;
}) {
  const [confirmation, setConfirmation] = useState<"post" | "cancel">();
  const history = new URLSearchParams({
    referenceType: doc.operationType,
    referenceId: doc.id,
  });
  return (
    <section className={panelClass}>
      <h2 className="text-lg font-semibold">Detail dokumen</h2>
      <p className="break-all text-sm text-muted">{doc.id}</p>
      <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Status</dt>
          <dd className="font-semibold">{statusLabels[doc.status]}</dd>
        </div>
        <div>
          <dt className="text-muted">Gudang</dt>
          <dd>{locations(doc)}</dd>
        </div>
        {doc.reason && (
          <div>
            <dt className="text-muted">Alasan</dt>
            <dd className="break-words">{doc.reason}</dd>
          </div>
        )}
        {doc.notes && (
          <div>
            <dt className="text-muted">Catatan</dt>
            <dd className="break-words">{doc.notes}</dd>
          </div>
        )}
        <div>
          <dt className="text-muted">Dibuat oleh</dt>
          <dd>
            {doc.creator.name} · {date(doc.createdAt)}
          </dd>
        </div>
        {doc.postedAt && (
          <div>
            <dt className="text-muted">Diposting oleh</dt>
            <dd>
              {doc.poster?.name} · {date(doc.postedAt)}
            </dd>
          </div>
        )}
        {doc.cancelledAt && (
          <div>
            <dt className="text-muted">Dibatalkan oleh</dt>
            <dd>
              {doc.canceller?.name} · {date(doc.cancelledAt)}
            </dd>
          </div>
        )}
      </dl>
      <ul
        aria-label="Baris produk"
        className="mt-5 divide-y divide-line border-y border-line"
      >
        {doc.items.map((row) => (
          <li
            key={row.product.id}
            className="flex flex-wrap justify-between gap-2 py-3 text-sm"
          >
            <div className="min-w-0">
              <p className="font-medium break-words">{row.product.name}</p>
              <p className="text-xs text-muted break-all">{row.product.sku}</p>
            </div>
            <div>
              {"expectedQuantity" in row &&
                doc.operationType === "STOCK_ADJUSTMENT" && (
                  <p className="text-xs text-muted">
                    Tercatat {formatStock(row.expectedQuantity)}
                  </p>
                )}
              {formatStock(
                "quantity" in row ? row.quantity : row.countedQuantity,
              )}{" "}
              {row.product.unit.code}
            </div>
          </li>
        ))}
      </ul>
      {doc.status === "POSTED" && (
        <Link
          className="mt-4 inline-block text-sm font-medium text-link hover:underline"
          to={"/riwayat-stok?" + history}
        >
          Lihat pergerakan stok
        </Link>
      )}
      {actionError && (
        <p className="mt-4 text-sm text-danger" role="alert">
          {actionError}
        </p>
      )}
      {editable &&
        doc.status === "DRAFT" &&
        (confirmation ? (
          <div className="mt-4 space-y-3 rounded-md border border-line p-3">
            <p className="text-sm">
              {confirmation === "post"
                ? "Posting dokumen akan mengubah stok dan mengunci draf."
                : "Batalkan draf ini? Saldo stok tetap sama."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy}
                onClick={() => {
                  void onAction(confirmation).finally(() =>
                    setConfirmation(undefined),
                  );
                }}
              >
                {confirmation === "post"
                  ? "Konfirmasi posting"
                  : "Konfirmasi pembatalan"}
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setConfirmation(undefined)}
              >
                Kembali
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => setConfirmation("post")}>
              Posting dokumen
            </Button>
            <Button variant="outline" disabled={busy} onClick={onEdit}>
              Edit draf
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setConfirmation("cancel")}
            >
              Batalkan draf
            </Button>
          </div>
        ))}
    </section>
  );
}

export function OperationsPage({
  operation,
  role,
}: {
  operation: Operation;
  role: Role;
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const canWrite = canWriteOperations(role);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [warehouse, setWarehouse] = useState<Reference>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [reload, setReload] = useState(0);
  const [list, setList] = useState<MasterList<StockDocument>>();
  const [loadedDoc, setDoc] = useState<DocumentDetails>();
  const doc = loadedDoc?.id === id ? loadedDoc : undefined;
  const [editing, setEditing] = useState(false);
  const [notification, setNotification] = useState<{
    id: string;
    message: string;
  }>();
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const filterWarehouse = warehouse?.id;
  const resource = "/inventory/" + operation.resource;

  useEffect(() => {
    const controller = new AbortController();
    setEditing(false);
    setError("");
    setActionError("");
    if (id) {
      setDoc(undefined);
      void request<{ item: DocumentDetails }>(resource + "/" + id, {
        signal: controller.signal,
      })
        .then(({ item }) => {
          if (controller.signal.aborted) return;
          if (item.operationType !== operation.type)
            setError("Dokumen stok tidak ditemukan pada halaman ini.");
          else setDoc(item);
        })
        .catch((failure) => {
          if (!controller.signal.aborted) setError(formError(failure));
        });
    } else {
      setList(undefined);
      const query = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        status,
        search,
      });
      if (filterWarehouse) query.set("warehouseId", filterWarehouse);
      if (operation.type !== "STOCK_TRANSFER")
        query.set("operationType", operation.type);
      void request<MasterList<StockDocument>>(resource + "?" + query, {
        signal: controller.signal,
      })
        .then((result) => {
          if (controller.signal.aborted) return;
          const last = Math.max(1, Math.ceil(result.total / pageSize));
          if (page > last) setPage(last);
          else setList(result);
        })
        .catch((failure) => {
          if (!controller.signal.aborted) setError(formError(failure));
        });
    }
    return () => controller.abort();
  }, [
    filterWarehouse,
    id,
    operation.type,
    page,
    pageSize,
    reload,
    resource,
    search,
    status,
  ]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(draft.trim());
  }

  async function act(action: "post" | "cancel") {
    if (!doc || busy) return;
    setBusy(true);
    setActionError("");
    setNotification(undefined);
    try {
      const { item } = await send<{ item: DocumentDetails }>(
        resource + "/" + doc.id + "/" + action,
        "POST",
        { version: doc.version },
      );
      setDoc(item);
      setNotification({
        id: item.id,
        message:
          item.status === "POSTED"
            ? "Dokumen berhasil diposting."
            : "Draf dibatalkan.",
      });
      setReload((value) => value + 1);
    } catch (failure) {
      setActionError(formError(failure));
    } finally {
      setBusy(false);
    }
  }

  if (id) {
    return (
      <>
        <PageHeader title={operation.label} />
        <Link
          to={operation.path}
          onClick={() => setNotification(undefined)}
          className="mb-4 inline-block text-sm font-medium text-link hover:underline"
        >
          Kembali ke daftar
        </Link>
        {notification?.id === id && (
          <p className="mb-4 text-sm" role="status">
            {notification.message}
          </p>
        )}
        {error && (
          <div className="space-y-2">
            <p role="alert" className="text-danger">
              {error}
            </p>
            <Button
              variant="outline"
              onClick={() => setReload((value) => value + 1)}
            >
              Muat ulang dokumen
            </Button>
          </div>
        )}
        {!doc && !error && <p role="status">Memuat dokumen…</p>}
        {doc?.id === id &&
          (canWrite && editing && doc.status === "DRAFT" ? (
            <OperationEditor
              operation={operation}
              doc={doc}
              onClose={() => setEditing(false)}
              onSaved={(item) => {
                setDoc(item);
                setEditing(false);
                setActionError("");
                setNotification({ id: item.id, message: "Draf disimpan." });
                setReload((value) => value + 1);
              }}
            />
          ) : (
            <Detail
              key={doc.id}
              doc={doc}
              editable={canWrite}
              onEdit={() => {
                setNotification(undefined);
                setEditing(true);
              }}
              onAction={act}
              busy={busy}
              actionError={actionError}
            />
          ))}
      </>
    );
  }

  const last = Math.max(1, Math.ceil((list?.total ?? 0) / pageSize));
  return (
    <>
      <PageHeader title={operation.label} />
      {canWrite &&
        (editing ? (
          <OperationEditor
            operation={operation}
            onClose={() => setEditing(false)}
            onSaved={(item) => {
              setNotification({ id: item.id, message: "Draf disimpan." });
              void navigate(operation.path + "/" + item.id);
            }}
          />
        ) : (
          <Button className="mb-4" onClick={() => setEditing(true)}>
            Buat draf
          </Button>
        ))}
      {!editing && (
        <section className={panelClass}>
          <div className="mb-4 grid gap-3 md:grid-cols-[2fr_1fr_2fr]">
            <form className="flex items-end gap-2" onSubmit={submitSearch}>
              <label className="min-w-0 flex-1 space-y-1 text-sm font-medium">
                Pencarian
                <input
                  className={fieldClass}
                  type="search"
                  maxLength={100}
                  placeholder="ID, gudang, atau keterangan"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
              </label>
              <Button variant="outline" type="submit">
                Cari
              </Button>
            </form>
            <label className="space-y-1 text-sm font-medium">
              Status
              <select
                className={fieldClass}
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Semua status</option>
                {Object.entries(statusLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <ReferenceSelect
              resource="warehouses"
              label="Filter gudang"
              name="warehouseFilter"
              filter
              selected={warehouse}
              onSelect={(item) => {
                setWarehouse(item);
                setPage(1);
              }}
            />
          </div>
          {!list && !error && <p role="status">Memuat daftar dokumen…</p>}
          {error && (
            <div className="space-y-2">
              <p role="alert" className="text-danger">
                {error}
              </p>
              <Button
                variant="outline"
                onClick={() => setReload((value) => value + 1)}
              >
                Muat ulang daftar
              </Button>
            </div>
          )}
          {list?.items.length === 0 && (
            <p className="text-sm text-muted">Belum ada dokumen yang cocok.</p>
          )}
          {!!list?.items.length && (
            <DocumentRows docs={list.items} path={operation.path} />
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
