import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { formError, request, send } from "@/features/auth/api";
import { fieldClass, panelClass } from "@/features/auth/credentials";
import { ReferenceSelect } from "@/features/master/ReferenceSelect";
import type { MasterList, Reference } from "@/features/master/resources";
import {
  formatStock,
  type DocumentDetails,
  type Operation,
} from "./operation-types";

type Snapshot = { quantity: string; sequence: number };

function sameSnapshot(actual?: Snapshot, expected?: Snapshot) {
  return (
    actual !== undefined &&
    expected !== undefined &&
    actual.sequence === expected.sequence &&
    actual.quantity === expected.quantity
  );
}
type Line = {
  key: string;
  product?: Reference;
  quantity: string;
  actual?: Snapshot;
  expected?: Snapshot;
  refresh: number;
};

function emptyLine(): Line {
  return { key: crypto.randomUUID(), quantity: "", refresh: 0 };
}

function recordedLines(doc?: DocumentDetails): Line[] {
  return (
    doc?.items.map((row) => ({
      key: row.product.id,
      product: { ...row.product, code: row.product.sku },
      quantity: "quantity" in row ? row.quantity : row.countedQuantity,
      expected:
        "expectedQuantity" in row && doc.operationType === "STOCK_ADJUSTMENT"
          ? { quantity: row.expectedQuantity, sequence: row.expectedSequence }
          : undefined,
      refresh: 0,
    })) ?? [emptyLine()]
  );
}

const quantityFormat = /^(?:0|[1-9][0-9]{0,14})(?:\.[0-9]{1,3})?$/;

function mills(text: string) {
  const [integer, fraction = ""] = text.split(".");
  return BigInt(integer + fraction.padEnd(3, "0"));
}

export function difference(count: string, recorded: string) {
  if (!quantityFormat.test(count) || !quantityFormat.test(recorded))
    return undefined;
  const delta = mills(count) - mills(recorded);
  const amount = delta < 0n ? -delta : delta;
  return (
    (delta < 0n ? "-" : delta > 0n ? "+" : "") +
    String(amount / 1000n) +
    "." +
    String(amount % 1000n).padStart(3, "0")
  );
}

function LineEditor({
  line,
  index,
  type,
  warehouseId,
  canRemove,
  change,
  remove,
  observe,
}: {
  line: Line;
  index: number;
  type: Operation["type"];
  warehouseId?: string;
  canRemove: boolean;
  change: (value: Partial<Line>) => void;
  remove: () => void;
  observe: (line: string, stock: Snapshot) => void;
}) {
  const productId = line.product?.id;
  const { key, refresh } = line;
  const opening = type === "OPENING_STOCK";
  const counting = type === "STOCK_ADJUSTMENT";
  const [error, setError] = useState("");

  useEffect(() => {
    if (opening || !warehouseId || !productId) return;
    const controller = new AbortController();
    setError("");
    const query = new URLSearchParams({
      warehouseId,
      productId,
      pageSize: "1",
    });
    void request<
      MasterList<{ quantityOnHand: string; postingSequence: number }>
    >("/inventory/balances?" + query, { signal: controller.signal })
      .then(({ items }) => {
        if (controller.signal.aborted) return;
        observe(key, {
          quantity: items[0]?.quantityOnHand ?? "0.000",
          sequence: items[0]?.postingSequence ?? 0,
        });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(formError(failure));
      });
    return () => controller.abort();
  }, [key, observe, opening, productId, refresh, warehouseId]);

  const preview =
    counting && line.expected && sameSnapshot(line.actual, line.expected)
      ? difference(line.quantity, line.expected.quantity)
      : undefined;
  const superseded =
    line.actual && line.expected && !sameSnapshot(line.actual, line.expected);
  const quantityLabel = counting
    ? "Kuantitas fisik"
    : opening
      ? "Kuantitas awal"
      : "Kuantitas transfer";
  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-semibold">Baris {index + 1}</legend>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <ReferenceSelect
          resource="products"
          label={"Produk " + (index + 1)}
          name={"product-" + index}
          selected={line.product}
          onSelect={(product) =>
            change({ product, actual: undefined, expected: undefined })
          }
        />
        <label className="block space-y-1 text-sm font-medium">
          {quantityLabel}
          <input
            className={fieldClass}
            name={"quantity-" + index}
            inputMode="decimal"
            maxLength={19}
            pattern={quantityFormat.source}
            placeholder="0.000"
            required
            value={line.quantity}
            onChange={(event) => change({ quantity: event.target.value })}
          />
        </label>
      </div>
      {!opening && productId && warehouseId && (
        <div className="space-y-1 text-sm">
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <p>
            {counting ? "Stok tercatat" : "Stok tersedia di asal"}{" "}
            {line.actual ? formatStock(line.actual.quantity) : "memuat…"}
          </p>
          {preview !== undefined && <p>Selisih {formatStock(preview)}</p>}
          {superseded && counting && (
            <p className="text-danger">
              Saldo draf telah berubah. Segarkan saldo dan tinjau hitungan
              fisik.
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError("");
              change({
                actual: undefined,
                expected: undefined,
                refresh: refresh + 1,
              });
            }}
          >
            Segarkan saldo
          </Button>
        </div>
      )}
      {canRemove && (
        <Button type="button" variant="outline" onClick={remove}>
          Hapus baris {index + 1}
        </Button>
      )}
    </fieldset>
  );
}

export function OperationEditor({
  operation,
  doc,
  onSaved,
  onClose,
}: {
  operation: Operation;
  doc?: DocumentDetails;
  onSaved: (doc: DocumentDetails) => void;
  onClose: () => void;
}) {
  const counting = operation.type === "STOCK_ADJUSTMENT";
  const transfer = operation.type === "STOCK_TRANSFER";
  const [warehouse, setWarehouse] = useState(
    doc?.warehouse ?? doc?.sourceWarehouse,
  );
  const [destination, setDestination] = useState(doc?.destinationWarehouse);
  const [lines, setLines] = useState(() => recordedLines(doc));
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const updateLine = useCallback((key: string, value: Partial<Line>) => {
    setLines((rows) =>
      rows.map((line) => (line.key === key ? { ...line, ...value } : line)),
    );
  }, []);

  const observe = useCallback((key: string, stock: Snapshot) => {
    setLines((rows) =>
      rows.map((line) =>
        line.key === key
          ? { ...line, actual: stock, expected: line.expected ?? stock }
          : line,
      ),
    );
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const productIds = lines.map((line) => line.product?.id);
    if (
      !warehouse ||
      (transfer && !destination) ||
      productIds.some((id) => !id)
    ) {
      setError("Pilih gudang dan produk untuk semua baris.");
      return;
    }
    if (new Set(productIds).size !== productIds.length) {
      setError("Gunakan satu baris per produk.");
      return;
    }
    if (transfer && warehouse.id === destination?.id) {
      setError("Gudang asal dan tujuan harus berbeda.");
      return;
    }
    if (
      lines.some(
        (line) =>
          !quantityFormat.test(line.quantity) ||
          (!counting && mills(line.quantity) === 0n),
      )
    ) {
      setError(
        counting
          ? "Gunakan desimal nonnegatif dengan maksimal tiga angka pecahan."
          : "Gunakan kuantitas positif dengan maksimal tiga angka pecahan.",
      );
      return;
    }
    if (
      counting &&
      lines.some((line) => !sameSnapshot(line.actual, line.expected))
    ) {
      setError("Segarkan saldo dan tinjau hitungan fisik sebelum menyimpan.");
      return;
    }
    const document = transfer
      ? {
          sourceWarehouseId: warehouse.id,
          destinationWarehouseId: destination?.id,
        }
      : {
          warehouseId: warehouse.id,
          reason: form.get("reason"),
          ...(!doc ? { operationType: operation.type } : {}),
        };
    const items = lines.map((line) => ({
      productId: line.product?.id,
      ...(transfer
        ? { quantity: line.quantity }
        : { countedQuantity: line.quantity }),
      ...(counting && line.expected
        ? {
            expectedQuantity: line.expected.quantity,
            expectedSequence: line.expected.sequence,
          }
        : {}),
    }));
    setError("");
    setPending(true);
    try {
      const result = await send<{ item: DocumentDetails }>(
        "/inventory/" + operation.resource + (doc ? "/" + doc.id : ""),
        doc ? "PATCH" : "POST",
        {
          ...document,
          notes: form.get("notes"),
          items,
          ...(doc ? { version: doc.version } : {}),
        },
      );
      onSaved(result.item);
    } catch (failure) {
      setError(formError(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={panelClass}>
      <h2 className="text-lg font-semibold">
        {doc ? "Edit draf" : "Buat draf"}
      </h2>
      <form className="mt-4" onSubmit={submit}>
        <fieldset className="min-w-0 space-y-4" disabled={pending}>
          <div className="grid gap-4 sm:grid-cols-2">
            <ReferenceSelect
              resource="warehouses"
              label={transfer ? "Gudang asal" : "Gudang"}
              name="warehouse"
              selected={warehouse}
              onSelect={(value) => {
                setWarehouse(value);
                setLines((rows) =>
                  rows.map((line) => ({
                    ...line,
                    expected: undefined,
                    actual: undefined,
                  })),
                );
              }}
            />
            {transfer && (
              <ReferenceSelect
                resource="warehouses"
                label="Gudang tujuan"
                name="destination"
                selected={destination}
                onSelect={setDestination}
              />
            )}
            {!transfer && (
              <label className="block space-y-1 text-sm font-medium">
                Alasan
                <input
                  className={fieldClass}
                  name="reason"
                  defaultValue={doc?.reason}
                  maxLength={240}
                  required
                />
              </label>
            )}
          </div>
          <label className="block space-y-1 text-sm font-medium">
            Catatan
            <textarea
              name="notes"
              className={fieldClass}
              defaultValue={doc?.notes ?? ""}
              maxLength={500}
              rows={2}
            />
          </label>
          {lines.map((line, index) => (
            <LineEditor
              key={line.key}
              line={line}
              index={index}
              type={operation.type}
              warehouseId={warehouse?.id}
              canRemove={lines.length > 1}
              change={(value) => updateLine(line.key, value)}
              observe={observe}
              remove={() =>
                setLines((rows) => rows.filter((row) => row.key !== line.key))
              }
            />
          ))}
          {lines.length < 12 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setLines((rows) => [...rows, emptyLine()])}
            >
              Tambah baris
            </Button>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">
              {pending ? "Menyimpan…" : "Simpan draf"}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              Tutup formulir
            </Button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
