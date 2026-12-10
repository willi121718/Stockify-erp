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
  type IssueDetail,
} from "./model";

type OrderRow = {
  key: string;
  product?: Reference;
  quantity: string;
  price: string;
};
type IssueRow = { key: string; productId: string; quantity: string };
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
  const [customer, setCustomer] = useState(doc?.customer);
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
      !customer ||
      !warehouse ||
      rows.some((row) => !row.product) ||
      subtotals.some((value) => value === undefined)
    ) {
      setError(
        "Isi pelanggan, gudang, produk, kuantitas positif, dan harga yang valid.",
      );
      return;
    }
    if (
      new Set(rows.map((row) => row.product?.id)).size !== rows.length ||
      total > maxMoney
    ) {
      setError(
        total > maxMoney
          ? "Nilai penjualan melampaui batas nominal."
          : "Gunakan satu baris per produk.",
      );
      return;
    }
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { item } = await send<{ item: OrderDetail }>(
        "/sales/orders" + (doc ? "/" + doc.id : ""),
        doc ? "PATCH" : "POST",
        {
          customerId: customer.id,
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
        {doc ? "Edit draf SO" : "Buat draf SO"}
      </h2>
      <form className="mt-4" onSubmit={submit}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <ReferenceSelect
              resource="customers"
              label="Pelanggan"
              name="customer"
              selected={customer}
              onSelect={setCustomer}
            />
            <ReferenceSelect
              resource="warehouses"
              label="Gudang asal"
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
              Perkiraan kirim{" "}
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
          <p className="text-sm text-muted">Maksimal 12 produk per SO.</p>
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
                  onSelect={(value) =>
                    change(row.key, {
                      product: value,
                      price: value?.sellingPrice ?? "",
                    })
                  }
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

export function IssueEditor({
  order,
  doc,
  close,
  saved,
}: {
  order: OrderDetail;
  doc?: IssueDetail;
  close: () => void;
  saved: (item: IssueDetail) => void;
}) {
  const [rows, setRows] = useState<IssueRow[]>(
    () =>
      doc?.items.map((line) => ({
        key: line.product.id,
        productId: line.product.id,
        quantity: line.issuedQuantity,
      })) ?? [{ key: rowId(), productId: "", quantity: "" }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function change(key: string, patch: Partial<IssueRow>) {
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
        setError("Pilih produk SO dan masukkan kuantitas positif.");
        return;
      }
      if (quantity > (exactUnits(line.remainingQuantity, 3) ?? 0n)) {
        setError(
          "Kuantitas pengeluaran melebihi sisa SO. Tinjau kembali jumlah pengeluaran.",
        );
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      const { item } = await send<{ item: IssueDetail }>(
        "/sales/issues" + (doc ? "/" + doc.id : ""),
        doc ? "PATCH" : "POST",
        {
          ...(doc ? { version: doc.version } : { salesOrderId: order.id }),
          notes: data.get("notes"),
          deliveryRef: data.get("deliveryRef"),
          items: rows.map((row) => ({
            productId: row.productId,
            issuedQuantity: row.quantity,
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
        {doc ? "Edit draf pengeluaran" : "Buat draf pengeluaran"}
      </h2>
      <p className="mt-2 break-all text-sm text-muted">
        {order.number} · {order.customer.name} · {order.warehouse.name}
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
            Maksimal 12 produk per pengeluaran.
          </p>
          {rows.map((row, index) => {
            const selected = order.items.find(
              (line) => line.product.id === row.productId,
            );
            const proposed = exactUnits(row.quantity, 3);
            const exceedsOrder =
              selected &&
              proposed !== undefined &&
              proposed > (exactUnits(selected.remainingQuantity, 3) ?? 0n);
            const exceedsStock =
              selected &&
              proposed !== undefined &&
              proposed > (exactUnits(selected.availableQuantity, 3) ?? 0n);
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
                    Produk SO
                    <select
                      className={fieldClass}
                      name={"issue-product-" + index}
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
                    Kuantitas dikeluarkan
                    <input
                      className={fieldClass}
                      name={"issue-quantity-" + index}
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
                    Sisa SO {decimalLabel(selected.remainingQuantity)}{" "}
                    {selected.unitCode} · Stok tersedia{" "}
                    {decimalLabel(selected.availableQuantity)}{" "}
                    {selected.unitCode}
                  </p>
                )}
                {(exceedsOrder || exceedsStock) && (
                  <p className="text-sm text-danger" role="alert">
                    {exceedsOrder && "Kuantitas melebihi sisa SO. "}
                    {exceedsStock &&
                      "Stok saat ini tidak mencukupi untuk posting."}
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
