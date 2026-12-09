import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { formError, request, type Role } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { PageHeader } from "@/features/shell/States";
import { MasterEditor } from "./MasterEditor";
import { ReferenceSelect } from "./ReferenceSelect";
import {
  canEditMaster,
  formatIdr,
  type MasterList,
  type MasterRecord,
  type MasterSpec,
  type Reference,
} from "./resources";

function MasterTable({
  spec,
  rows,
  role,
  editing,
  onEdit,
}: {
  spec: MasterSpec;
  rows: MasterRecord[];
  role: Role;
  editing: boolean;
  onEdit?: (item: MasterRecord) => void;
}) {
  const products = spec.resource === "products";
  const hidePurchase = role === "SALES";
  const headings = products
    ? [
        "SKU",
        "Nama",
        "Kategori / satuan",
        ...(!hidePurchase ? ["Harga beli"] : []),
        "Harga jual",
        "Minimum stok",
        "Status",
      ]
    : [
        "Kode",
        "Nama",
        ...(spec.resource === "suppliers" || spec.resource === "customers"
          ? ["Kontak"]
          : []),
        "Status",
      ];
  return (
    <div
      className="overflow-x-auto"
      tabIndex={0}
      role="region"
      aria-label={`Tabel ${spec.label.toLowerCase()}`}
    >
      <table className="w-full text-left text-sm">
        <thead className="bg-background text-muted">
          <tr>
            {headings.map((heading) => (
              <th
                key={heading}
                scope="col"
                className="px-3 py-2.5 whitespace-nowrap"
              >
                {heading}
              </th>
            ))}
            {onEdit && (
              <th scope="col" className="px-3 py-2.5">
                Tindakan
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((item) => (
            <tr key={item.id} className="hover:bg-background">
              <td className="px-3 py-3 font-medium whitespace-nowrap">
                {"sku" in item ? item.sku : item.code}
              </td>
              <td className="min-w-36 px-3 py-3">{item.name}</td>
              {"sku" in item && (
                <>
                  <td className="min-w-32 px-3 py-3 text-muted">
                    {item.category.name} / {item.unit.code}
                  </td>
                  {!hidePurchase && (
                    <td className="px-3 py-3 whitespace-nowrap">
                      {item.purchasePrice === undefined
                        ? "—"
                        : formatIdr(item.purchasePrice)}
                    </td>
                  )}
                  <td className="px-3 py-3 whitespace-nowrap">
                    {formatIdr(item.sellingPrice)}
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    {item.minimumStock.replace(".", ",")}
                  </td>
                </>
              )}
              {"contactName" in item && (
                <td className="min-w-36 px-3 py-3 text-muted">
                  {item.contactName ?? item.email ?? item.phone ?? "—"}
                </td>
              )}
              <td className="px-3 py-3">
                <span
                  className={`rounded-full px-2 py-1 text-xs ${item.isActive ? "bg-accent text-link" : "border border-line text-muted"}`}
                >
                  {item.isActive ? "Aktif" : "Nonaktif"}
                </span>
              </td>
              {onEdit && (
                <td className="px-3 py-3">
                  <Button
                    variant="outline"
                    type="button"
                    aria-label={`Edit ${item.name}`}
                    disabled={editing}
                    onClick={() => onEdit(item)}
                  >
                    Edit
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MasterPage({ spec, role }: { spec: MasterSpec; role: Role }) {
  const canEdit = canEditMaster(spec, role);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState<Reference>();
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [list, setList] = useState<MasterList>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<"new" | MasterRecord>();
  const [opening, setOpening] = useState(false);
  const categoryId = category?.id;

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      search,
      status,
    });
    if (categoryId) query.set("categoryId", categoryId);
    setList(undefined);
    setError("");
    void request<MasterList>(`/${spec.resource}?${query}`, {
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
    return () => controller.abort();
  }, [categoryId, page, pageSize, search, spec.resource, status, version]);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  async function edit(item: MasterRecord) {
    setOpening(true);
    setNotice("");
    setError("");
    try {
      const detail = await request<{ item: MasterRecord }>(
        `/${spec.resource}/${item.id}`,
      );
      setEditor(detail.item);
    } catch (failure) {
      setError(formError(failure));
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title={spec.label} description={spec.description} />
        {canEdit && (
          <Button
            type="button"
            disabled={opening || !!editor}
            onClick={() => {
              setEditor("new");
              setNotice("");
            }}
          >
            Tambah {spec.label.toLowerCase()}
          </Button>
        )}
      </div>
      {notice && (
        <p role="status" className="mb-4 text-sm text-link">
          {notice}
        </p>
      )}
      {editor && canEdit && (
        <div className="mb-5">
          <MasterEditor
            key={editor === "new" ? "new" : editor.id}
            spec={spec}
            existing={editor === "new" ? undefined : editor}
            cancel={() => setEditor(undefined)}
            saved={() => {
              setEditor(undefined);
              setNotice("Data berhasil disimpan.");
              setVersion((value) => value + 1);
            }}
          />
        </div>
      )}
      <section className={panelClass}>
        <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <form onSubmit={applySearch} className="flex items-end gap-2">
            <label className="min-w-0 flex-1 space-y-1 text-sm font-medium">
              Pencarian
              <input
                className={fieldClass}
                type="search"
                placeholder="Kode atau nama"
                maxLength={100}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </label>
            <Button type="submit" variant="outline">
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
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </label>
          {spec.resource === "products" && (
            <ReferenceSelect
              resource="categories"
              label="Filter kategori"
              name="categoryFilter"
              selected={category}
              onSelect={(item) => {
                setCategory(item);
                setPage(1);
              }}
              filter
            />
          )}
        </div>
        {opening && (
          <p role="status" className="mb-3 text-sm text-muted">
            Memuat detail…
          </p>
        )}
        {error && (
          <div className="my-3 flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => setVersion((value) => value + 1)}
            >
              Muat ulang daftar
            </Button>
          </div>
        )}
        {!list && !error && (
          <p className="py-4 text-sm text-muted" role="status">
            Memuat data…
          </p>
        )}
        {list?.items.length === 0 && (
          <p className="py-4 text-sm text-muted">Belum ada data yang cocok.</p>
        )}
        {!!list?.items.length && (
          <MasterTable
            spec={spec}
            rows={list.items}
            role={role}
            editing={opening || !!editor}
            onEdit={canEdit ? (item) => void edit(item) : undefined}
          />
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
