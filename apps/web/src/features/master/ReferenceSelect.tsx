import { useEffect, useId, useState } from "react";
import { request } from "@/features/auth/api";
import { fieldClass } from "@/features/auth/credentials";
import type { MasterList, Reference } from "./resources";

export function ReferenceSelect({
  resource,
  label,
  name,
  selected,
  onSelect,
  filter = false,
}: {
  resource:
    | "categories"
    | "units"
    | "warehouses"
    | "products"
    | "suppliers"
    | "customers";
  label: string;
  name: string;
  selected?: Reference;
  onSelect: (
    value: (Reference & { sellingPrice?: string }) | undefined,
  ) => void;
  filter?: boolean;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<(Reference & { sellingPrice?: string })[]>(
    [],
  );
  const [status, setStatus] = useState<"loading" | "error" | "ready">(
    "loading",
  );
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      status: filter ? "all" : "active",
      pageSize: "25",
      search: search.trim(),
    });
    const timer = window.setTimeout(() => {
      setStatus("loading");
      void request<
        MasterList<Reference & { sku?: string; sellingPrice?: string }>
      >(`/${resource}?${query}`, {
        signal: controller.signal,
      })
        .then((result) => {
          if (!controller.signal.aborted) {
            setItems(
              result.items.map((item) => ({
                ...item,
                code: item.sku ?? item.code,
              })),
            );
            setStatus("ready");
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setStatus("error");
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filter, resource, retry, search]);

  const options =
    selected && !items.some((item) => item.id === selected.id)
      ? [selected, ...items]
      : items;
  return (
    <div className="space-y-1.5 text-sm">
      <label className="font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        className={fieldClass}
        type="search"
        aria-label={`Cari ${label.toLowerCase()}`}
        placeholder={`Cari ${label.toLowerCase()}`}
        value={search}
        maxLength={100}
        onChange={(event) => setSearch(event.target.value)}
      />
      <select
        id={id}
        name={name}
        className={fieldClass}
        required={!filter}
        value={selected?.id ?? ""}
        onChange={(event) =>
          onSelect(options.find((item) => item.id === event.target.value))
        }
      >
        <option value="">
          {filter
            ? resource === "warehouses"
              ? "Semua gudang"
              : resource === "suppliers"
                ? "Semua pemasok"
                : resource === "customers"
                  ? "Semua pelanggan"
                  : resource === "products"
                    ? "Semua produk"
                    : "Semua kategori"
            : "Pilih " + label.toLowerCase()}
        </option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.code} · {item.name}
            {item.isActive ? "" : " (nonaktif)"}
          </option>
        ))}
      </select>
      {status === "loading" && (
        <p role="status" className="text-xs text-muted">
          Memuat pilihan…
        </p>
      )}
      {status === "error" && (
        <p className="text-xs text-danger" role="alert">
          Pilihan gagal dimuat.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => setRetry((count) => count + 1)}
          >
            Coba lagi
          </button>
        </p>
      )}
      {status === "ready" && !options.length && (
        <p className="text-xs text-muted">Pilihan tidak ditemukan.</p>
      )}
    </div>
  );
}
