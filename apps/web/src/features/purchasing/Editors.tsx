import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { formError, send } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { ReferenceSelect } from "@/features/master/ReferenceSelect";
import { formatIdr, type Reference } from "@/features/master/resources";
import {
  decimalLabel,
  exactUnits,
  lineMoney,
  moneyString,
  today,
  type OrderDetail,
  type ReceiptDetail,
} from "./model";

type OrderRow = {
  key: string;
  product?: Reference;
  quantity: string;
  price: string;
};
type ReceiptRow = { key: string; productId: string; quantity: string };
const rowId = () => crypto.randomUUID();
const maxMoney = 999999999999999999n;

function Footer({
  busy,
  error,
  close,
}: {
  busy: boolean;
  error: string;
  close: () => void;
}) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{busy ? "Menyimpan…" : "Simpan draf"}</Button>
        <Button type="button" variant="outline" onClick={close}>
          Tutup formulir
        </Button>
      </div>
    </>
  );
}

export function OrderEditor({
  doc,
  close,
  saved,
}: {
  doc?: OrderDetail;
  close: () => void;
  saved: (item: OrderDetail) => void;
}) {
  const [supplier, setSupplier] = useState(doc?.supplier);
  const [warehouse, setWarehouse] = useState(doc?.warehouse);
  const [rows, setRows] = useState<OrderRow[]>(
    () =>
      doc?.items.map((line) => ({
        key: line.product.id,
        product: { ...line.product, code: line.product.sku, isActive: true },
        quantity: line.orderedQuantity,
        price: line.unitPrice ?? "",
      })) ?? [{ key: rowId(), quantity: "", price: "" }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const subtotals = rows.map((row) => lineMoney(row.quantity, row.price));
  const total = subtotals.reduce<bigint>((sum, line) => sum + (line ?? 0n), 0n);
  function change(key: string, patch: Partial<OrderRow>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (
      !supplier ||
      !warehouse ||
      rows.some((row) => !row.product) ||
      subtotals.some((value) => value === undefined)
    ) {
      setError(
        "Isi pemasok, gudang, produk, kuantitas positif, dan harga yang valid.",
      );
      return;
    }
    if (
      new Set(rows.map((row) => row.product?.id)).size !== rows.length ||
      total > maxMoney
    ) {
      setError(
        total > maxMoney
          ? "Nilai pembelian melampaui batas nominal."
          : "Gunakan satu baris per produk.",
      );
      return;
    }
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { item } = await send<{ item: OrderDetail }>(
        "/purchasing/orders" + (doc ? "/" + doc.id : ""),
        doc ? "PATCH" : "POST",
        {
          supplierId: supplier.id,
          warehouseId: warehouse.id,
          orderDate: data.get("orderDate"),
          expectedDeliveryDate: data.get("expectedDeliveryDate") || null,
          notes: data.get("notes"),
          items: rows.map((row) => ({
            productId: row.product?.id,
            orderedQuantity: row.quantity,
            unitPrice: row.price,
          })),
          ...(doc ? { version: doc.version } : {}),
        },
      );
      saved(item);
    } catch (failure) {
      setError(formError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={panelClass}>
      <h2 className="text-lg font-semibold">
        {doc ? "Edit draf PO" : "Buat draf PO"}
      </h2>
      <form className="mt-4" onSubmit={submit}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <ReferenceSelect
              resource="suppliers"
              label="Pemasok"
              name="supplier"
              selected={supplier}
              onSelect={setSupplier}
            />
            <ReferenceSelect
              resource="warehouses"
              label="Gudang tujuan"
              name="warehouse"
              selected={warehouse}
              onSelect={setWarehouse}
            />
            <label className="text-sm">
              Tanggal pesanan{" "}
              <input
                className={fieldClass}
                name="orderDate"
                type="date"
                defaultValue={doc?.orderDate ?? today()}
                required
              />
            </label>
            <label className="text-sm">
              Perkiraan tiba{" "}
              <input
                className={fieldClass}
                name="expectedDeliveryDate"
                type="date"
                defaultValue={doc?.expectedDeliveryDate ?? ""}
              />
            </label>
          </div>
          <label className="block text-sm">
            Catatan{" "}
            <textarea
              className={fieldClass}
              name="notes"
              maxLength={500}
              rows={2}
              defaultValue={doc?.notes ?? ""}
            />
          </label>
          <p className="text-sm text-muted">Maksimal 12 produk per PO.</p>
          {rows.map((row, index) => (
            <fieldset
              key={row.key}
              className="min-w-0 space-y-3 rounded-md border border-line p-3"
            >
              <legend className="px-1 text-sm font-medium">
                Baris {index + 1}
              </legend>
              <div className="grid items-start gap-3 md:grid-cols-[2fr_1fr_1fr]">
                <ReferenceSelect
                  resource="products"
                  label={"Produk " + (index + 1)}
                  name={"product-" + index}
                  selected={row.product}
                  onSelect={(value) => change(row.key, { product: value })}
                />
                <label className="text-sm">
                  Kuantitas pesan
                  <input
                    className={fieldClass}
                    name={"quantity-" + index}
                    required
                    inputMode="decimal"
                    maxLength={19}
                    value={row.quantity}
                    onChange={(event) =>
                      change(row.key, { quantity: event.target.value })
                    }
                  />
                </label>
                <label className="text-sm">
                  Harga satuan IDR
                  <input
                    className={fieldClass}
                    name={"price-" + index}
                    required
                    inputMode="decimal"
                    maxLength={19}
                    value={row.price}
                    onChange={(event) =>
                      change(row.key, { price: event.target.value })
                    }
                  />
                </label>
              </div>
              {subtotals[index] !== undefined && (
                <p className="text-sm">
                  Subtotal {formatIdr(moneyString(subtotals[index]))}
                </p>
              )}
              {rows.length > 1 && (
                <Button
                  variant="outline"
                  type="button"
                  onClick={() =>
                    setRows((current) =>
                      current.filter((line) => line.key !== row.key),
                    )
                  }
                >
                  Hapus baris {index + 1}
                </Button>
              )}
            </fieldset>
          ))}
          {rows.length < 12 && (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setRows((current) => [
                  ...current,
                  { key: rowId(), quantity: "", price: "" },
                ])
              }
            >
              Tambah baris
            </Button>
          )}
          {subtotals.every((value) => value !== undefined) && (
            <p className="font-semibold">
              Total {formatIdr(moneyString(total))}
            </p>
          )}
          <Footer busy={busy} error={error} close={close} />
        </fieldset>
      </form>
    </section>
  );
}

export function ReceiptEditor({
  order,
  doc,
  close,
  saved,
}: {
  order: OrderDetail;
  doc?: ReceiptDetail;
  close: () => void;
  saved: (item: ReceiptDetail) => void;
}) {
  const [rows, setRows] = useState<ReceiptRow[]>(
    () =>
      doc?.items.map((line) => ({
        key: line.product.id,
        productId: line.product.id,
        quantity: line.receivedQuantity,
      })) ?? [{ key: rowId(), productId: "", quantity: "" }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function change(key: string, patch: Partial<ReceiptRow>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    if (new Set(rows.map((row) => row.productId)).size !== rows.length) {
      setError("Gunakan satu baris per produk.");
      return;
    }
    for (const row of rows) {
      const quantity = exactUnits(row.quantity, 3);
      const line = order.items.find(
        (item) => item.product.id === row.productId,
      );
      if (!line || quantity === undefined || quantity <= 0n) {
        setError("Pilih produk PO dan masukkan kuantitas positif.");
        return;
      }
      if (quantity > (exactUnits(line.remainingQuantity, 3) ?? 0n)) {
        setError(
          "Kuantitas penerimaan melebihi sisa PO. Tinjau kembali jumlah penerimaan.",
        );
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      const { item } = await send<{ item: ReceiptDetail }>(
        "/purchasing/receipts" + (doc ? "/" + doc.id : ""),
        doc ? "PATCH" : "POST",
        {
          ...(doc ? { version: doc.version } : { purchaseOrderId: order.id }),
          notes: data.get("notes"),
          deliveryRef: data.get("deliveryRef"),
          items: rows.map((row) => ({
            productId: row.productId,
            receivedQuantity: row.quantity,
          })),
        },
      );
      saved(item);
    } catch (failure) {
      setError(formError(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={panelClass}>
      <h2 className="text-lg font-semibold">
        {doc ? "Edit draf penerimaan" : "Buat draf penerimaan"}
      </h2>
      <p className="mt-2 break-all text-sm text-muted">
        {order.number} · {order.supplier.name} · {order.warehouse.name}
      </p>
      <form className="mt-4" onSubmit={submit}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Referensi surat jalan{" "}
              <input
                className={fieldClass}
                name="deliveryRef"
                maxLength={120}
                defaultValue={doc?.deliveryRef ?? ""}
              />
            </label>
            <label className="text-sm">
              Catatan{" "}
              <textarea
                className={fieldClass}
                name="notes"
                rows={2}
                maxLength={500}
                defaultValue={doc?.notes ?? ""}
              />
            </label>
          </div>
          <p className="text-sm text-muted">
            Maksimal 12 produk per penerimaan.
          </p>
          {rows.map((row, index) => {
            const selected = order.items.find(
              (line) => line.product.id === row.productId,
            );
            return (
              <fieldset
                key={row.key}
                className="min-w-0 space-y-3 rounded-md border border-line p-3"
              >
                <legend className="px-1 text-sm font-medium">
                  Baris {index + 1}
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="min-w-0 text-sm">
                    Produk PO
                    <select
                      className={fieldClass}
                      name={"receipt-product-" + index}
                      required
                      value={row.productId}
                      onChange={(event) =>
                        change(row.key, { productId: event.target.value })
                      }
                    >
                      <option value="">Pilih produk</option>
                      {order.items
                        .filter(
                          (line) =>
                            line.remainingQuantity !== "0.000" ||
                            line.product.id === row.productId,
                        )
                        .map((line) => (
                          <option key={line.product.id} value={line.product.id}>
                            {line.product.sku} · {line.product.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    Kuantitas diterima
                    <input
                      className={fieldClass}
                      name={"receipt-quantity-" + index}
                      required
                      inputMode="decimal"
                      maxLength={19}
                      value={row.quantity}
                      onChange={(event) =>
                        change(row.key, { quantity: event.target.value })
                      }
                    />
                  </label>
                </div>
                {selected && (
                  <p className="text-sm text-muted">
                    Sisa PO {decimalLabel(selected.remainingQuantity)}{" "}
                    {selected.unitCode}
                  </p>
                )}
                {rows.length > 1 && (
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() =>
                      setRows((current) =>
                        current.filter((line) => line.key !== row.key),
                      )
                    }
                  >
                    Hapus baris {index + 1}
                  </Button>
                )}
              </fieldset>
            );
          })}
          {rows.length < 12 && (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setRows((current) => [
                  ...current,
                  { key: rowId(), productId: "", quantity: "" },
                ])
              }
            >
              Tambah baris
            </Button>
          )}
          <Footer busy={busy} error={error} close={close} />
        </fieldset>
      </form>
    </section>
  );
}
