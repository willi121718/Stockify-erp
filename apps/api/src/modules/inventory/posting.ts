import { lockCatalogStock } from "../../db/catalog-stock-lock.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { MovementType } from "../../generated/prisma/enums.js";
import { AuthError, userId } from "../auth/policy.js";

export type InventoryPosting = {
  organizationId: number;
  warehouseId: string;
  productId: string;
  performedBy: string;
  operationId: string;
  movementType: MovementType;
  quantityDelta: string;
  reference?: { type: string; id: string; line?: string };
};

const maxQuantity = new Prisma.Decimal("999999999999999.999");

export function signedQuantity(value: string, type: MovementType) {
  if (
    typeof value !== "string" ||
    value.length > 20 ||
    !/^-?(?:0|[1-9][0-9]{0,14})(?:\.[0-9]{1,3})?$/.test(value)
  ) {
    throw new AuthError(
      400,
      "Gunakan kuantitas desimal bertanda dengan maksimal tiga angka pecahan.",
    );
  }
  const quantity = new Prisma.Decimal(value);
  if (
    quantity.isZero() ||
    (type !== "INCREASE" && type !== "DECREASE") ||
    (type === "INCREASE" ? quantity.isNegative() : !quantity.isNegative())
  ) {
    throw new AuthError(
      400,
      "Arah pergerakan harus cocok dengan kuantitas dan delta tidak boleh nol.",
    );
  }
  return quantity;
}

function identifier(value: string, maxLength: number) {
  if (
    typeof value !== "string" ||
    value.length > maxLength ||
    !/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(value)
  ) {
    throw new AuthError(400, "Identitas operasi atau referensi tidak valid.");
  }
  return value;
}

function quantities<
  T extends {
    quantityDelta: Prisma.Decimal;
    quantityBefore: Prisma.Decimal;
    quantityAfter: Prisma.Decimal;
  },
>(row: T) {
  return {
    ...row,
    quantityDelta: row.quantityDelta.toFixed(3),
    quantityBefore: row.quantityBefore.toFixed(3),
    quantityAfter: row.quantityAfter.toFixed(3),
  };
}

/** Call from a ReadCommitted Prisma transaction. Propagate persistence errors to roll back the caller. */
export async function postInventory(
  tx: Prisma.TransactionClient & { $disconnect?: never },
  input: InventoryPosting,
) {
  if (typeof Reflect.get(tx, "$disconnect") === "function")
    throw new Error("Posting persediaan memerlukan transaksi caller.");
  const { organizationId, movementType } = input;
  if (!Number.isSafeInteger(organizationId) || organizationId !== 1) {
    throw new AuthError(400, "Organisasi posting tidak valid.");
  }
  const warehouseId = userId(input.warehouseId);
  const productId = userId(input.productId);
  const performedBy = userId(input.performedBy);
  const operationId = identifier(input.operationId, 120);
  const delta = signedQuantity(input.quantityDelta, movementType);
  const referenceType = input.reference
    ? identifier(input.reference.type, 40)
    : null;
  const referenceId = input.reference
    ? identifier(input.reference.id, 120)
    : null;
  const referenceLine =
    input.reference?.line === undefined
      ? null
      : identifier(input.reference.line, 80);

  const [settings] = await tx.$queryRaw<{ isolation: string }[]>`
    SELECT current_setting('transaction_isolation') AS isolation
  `;
  if (settings?.isolation !== "read committed") {
    throw new Error("Posting persediaan memerlukan isolasi ReadCommitted.");
  }
  await lockCatalogStock(tx, organizationId);

  const previous = await tx.stockMovement.findUnique({
    where: { organizationId_operationId: { organizationId, operationId } },
  });
  if (previous) {
    if (
      previous.warehouseId !== warehouseId ||
      previous.productId !== productId ||
      previous.performedBy !== performedBy ||
      previous.movementType !== movementType ||
      !previous.quantityDelta.equals(delta) ||
      previous.referenceType !== referenceType ||
      previous.referenceId !== referenceId ||
      previous.referenceLine !== referenceLine
    ) {
      throw new AuthError(
        409,
        "Identitas operasi sudah dipakai dengan payload berbeda.",
      );
    }
    return { movement: quantities(previous), replayed: true };
  }

  const [state] = await tx.$queryRaw<
    {
      warehouseActive: boolean | null;
      productActive: boolean | null;
      actorActive: boolean | null;
      balanceId: string | null;
      quantityOnHand: Prisma.Decimal | null;
      postingSequence: number | null;
    }[]
  >`
    WITH input AS (
      SELECT ${organizationId}::smallint AS organization_id,
             ${warehouseId}::uuid AS warehouse_id,
             ${productId}::uuid AS product_id,
             ${performedBy}::uuid AS actor_id
    )
    SELECT w.is_active AS "warehouseActive", p.is_active AS "productActive",
           a.is_active AS "actorActive", b.id AS "balanceId",
           b.quantity_on_hand AS "quantityOnHand", b.posting_sequence AS "postingSequence"
    FROM input i
    LEFT JOIN stockify.warehouse w ON w.organization_id = i.organization_id AND w.id = i.warehouse_id
    LEFT JOIN stockify.product p ON p.organization_id = i.organization_id AND p.id = i.product_id
    LEFT JOIN stockify."user" a ON a.organization_id = i.organization_id AND a.id = i.actor_id
    LEFT JOIN stockify.inventory_balance b ON b.organization_id = i.organization_id
      AND b.warehouse_id = i.warehouse_id AND b.product_id = i.product_id
  `;
  if (
    !state ||
    state.warehouseActive === null ||
    state.productActive === null ||
    state.actorActive === null
  )
    throw new AuthError(
      404,
      "Gudang, produk, atau pelaku tidak ditemukan dalam organisasi.",
    );
  if (!state.warehouseActive || !state.productActive || !state.actorActive)
    throw new AuthError(409, "Gudang, produk, dan pelaku harus aktif.");

  const key = { organizationId, warehouseId, productId };
  const before = state.quantityOnHand ?? new Prisma.Decimal(0);
  const after = before.plus(delta);
  if (after.lt(0)) throw new AuthError(409, "Stok tidak mencukupi.");
  if (after.gt(maxQuantity))
    throw new AuthError(409, "Saldo melampaui kapasitas kuantitas.");
  const previousSequence = state.postingSequence ?? 0;
  const sequence = previousSequence + 1;

  if (state.balanceId) {
    const result = await tx.inventoryBalance.updateMany({
      where: {
        id: state.balanceId,
        quantityOnHand: before,
        postingSequence: previousSequence,
      },
      data: { quantityOnHand: after, postingSequence: sequence },
    });
    if (result.count !== 1)
      throw new AuthError(409, "Saldo berubah selama posting.");
  } else {
    await tx.inventoryBalance.create({
      data: { ...key, quantityOnHand: after, postingSequence: sequence },
    });
  }

  const movement = await tx.stockMovement.create({
    data: {
      ...key,
      operationId,
      performedBy,
      movementType,
      postingSequence: sequence,
      quantityDelta: delta,
      quantityBefore: before,
      quantityAfter: after,
      referenceType,
      referenceId,
      referenceLine,
    },
  });
  return { movement: quantities(movement), replayed: false };
}
