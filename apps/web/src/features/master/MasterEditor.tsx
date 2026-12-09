import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { formError, send } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { ReferenceSelect } from "./ReferenceSelect";
import type { MasterRecord, MasterSpec, Partner, Reference } from "./resources";

export function MasterEditor({
  spec,
  existing,
  cancel,
  saved,
}: {
  spec: MasterSpec;
  existing?: MasterRecord;
  cancel: () => void;
  saved: (item: MasterRecord) => void;
}) {
  const firstField = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const product = existing && "sku" in existing ? existing : undefined;
  const details = existing as Partner | undefined;
  const [category, setCategory] = useState<Reference | undefined>(
    product?.category,
  );
  const [unit, setUnit] = useState<Reference | undefined>(product?.unit);
  const isProduct = spec.resource === "products";
  const isPartner =
    spec.resource === "suppliers" || spec.resource === "customers";
  const codeLabel = isProduct ? "SKU" : "Kode";

  useEffect(() => {
    firstField.current?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload: Record<string, string | null | boolean> = {
      isActive: form.has("isActive"),
    };
    for (const [key, value] of form) {
      if (typeof value === "string" && key !== "isActive")
        payload[key] = value.trim() || null;
    }
    setPending(true);
    setError("");
    try {
      const { item } = await send<{ item: MasterRecord }>(
        `/${spec.resource}${existing ? "/" + existing.id : ""}`,
        existing ? "PATCH" : "POST",
        payload,
      );
      saved(item);
    } catch (failure) {
      setError(formError(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={panelClass}>
      <h2 className="text-lg font-semibold">
        {existing ? "Edit" : "Tambah"} {spec.label.toLowerCase()}
      </h2>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm font-medium">
            {codeLabel}
            <input
              ref={firstField}
              className={fieldClass}
              name={isProduct ? "sku" : "code"}
              defaultValue={
                existing && ("sku" in existing ? existing.sku : existing.code)
              }
              maxLength={40}
              required
            />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Nama
            <input
              className={fieldClass}
              name="name"
              defaultValue={existing?.name}
              maxLength={120}
              required
            />
          </label>
          {isProduct && (
            <>
              <ReferenceSelect
                resource="categories"
                label="Kategori"
                name="categoryId"
                selected={category}
                onSelect={setCategory}
              />
              <ReferenceSelect
                resource="units"
                label="Satuan"
                name="unitId"
                selected={unit}
                onSelect={setUnit}
              />
              <label className="block space-y-1 text-sm font-medium">
                Harga beli (IDR)
                <input
                  className={fieldClass}
                  name="purchasePrice"
                  inputMode="decimal"
                  defaultValue={product?.purchasePrice ?? "0.00"}
                  maxLength={19}
                  required
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Harga jual (IDR)
                <input
                  className={fieldClass}
                  name="sellingPrice"
                  inputMode="decimal"
                  defaultValue={product?.sellingPrice ?? "0.00"}
                  maxLength={19}
                  required
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Minimum stok
                <input
                  className={fieldClass}
                  name="minimumStock"
                  inputMode="decimal"
                  defaultValue={product?.minimumStock ?? "0.000"}
                  maxLength={19}
                  required
                />
              </label>
              <p className="self-center text-xs text-muted">
                Gunakan titik untuk pecahan. Harga maksimal 2 angka pecahan.
                Minimum stok maksimal 3 angka pecahan.
              </p>
            </>
          )}
          {spec.resource === "warehouses" && (
            <label className="block space-y-1 text-sm font-medium">
              Alamat
              <textarea
                className={fieldClass}
                name="address"
                defaultValue={details?.address ?? ""}
                maxLength={500}
                rows={2}
              />
            </label>
          )}
          {isPartner && (
            <>
              <label className="block space-y-1 text-sm font-medium">
                Nama kontak
                <input
                  className={fieldClass}
                  name="contactName"
                  defaultValue={details?.contactName ?? ""}
                  maxLength={120}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Email
                <input
                  className={fieldClass}
                  name="email"
                  type="email"
                  defaultValue={details?.email ?? ""}
                  maxLength={254}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Telepon
                <input
                  className={fieldClass}
                  name="phone"
                  type="tel"
                  defaultValue={details?.phone ?? ""}
                  maxLength={40}
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Alamat
                <textarea
                  className={fieldClass}
                  name="address"
                  defaultValue={details?.address ?? ""}
                  maxLength={500}
                  rows={2}
                />
              </label>
            </>
          )}
        </div>
        {(isProduct ||
          spec.resource === "categories" ||
          spec.resource === "warehouses") && (
          <label className="block space-y-1 text-sm font-medium">
            Deskripsi
            <textarea
              className={fieldClass}
              name="description"
              defaultValue={existing?.description ?? ""}
              maxLength={500}
              rows={2}
            />
          </label>
        )}
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            name="isActive"
            type="checkbox"
            defaultChecked={existing?.isActive ?? true}
          />{" "}
          Aktif
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={cancel}
          >
            Batal
          </Button>
        </div>
      </form>
    </section>
  );
}
