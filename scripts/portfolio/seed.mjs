import assert from "node:assert/strict";
import console from "node:console";
import process from "node:process";
import { URLSearchParams } from "node:url";
import {
  anchor,
  date,
  master,
  money,
  orders,
  prefix,
  products,
  quantity,
} from "./dataset.mjs";
import { withProduction } from "./production.mjs";

const routes = {
  purchase: {
    orders: "/purchasing/orders",
    fulfillment: "/purchasing/receipts",
    party: "supplier",
    parent: "purchaseOrderId",
    units: "receivedQuantity",
    value: "receivedValue",
    states: ["CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED"],
  },
  sales: {
    orders: "/sales/orders",
    fulfillment: "/sales/issues",
    party: "customer",
    parent: "salesOrderId",
    units: "issuedQuantity",
    value: "issuedValue",
    states: ["CONFIRMED", "PARTIALLY_FULFILLED", "FULFILLED"],
  },
};
const formatDate = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeZone: "Asia/Jakarta",
});
const tagged = (kind, index) =>
  prefix + kind + String(index + 1).padStart(2, "0");
const cents = (amount) => BigInt(amount.replace(".", ""));
let phase = "production preflight";

async function seed({ call, db, actorId }) {
  const today = formatDate.format(new Date());
  assert(today >= anchor, "Portfolio order dates cannot be in the future");
  const counts = {};
  const writes = { created: 0, confirmed: 0, posted: 0 };
  const list = async (path, filters) => {
    const rows = [];
    for (let page = 1; ; page++) {
      const url =
        path + "?" + new URLSearchParams({ ...filters, pageSize: 100, page });
      const { items, total } = await call(url);
      rows.push(...items);
      if (rows.length >= total) return rows;
      assert(items.length > 0);
    }
  };
  const lookup = async (path, field) => {
    const rows = await list(path, { search: prefix });
    assert.equal(new Set(rows.map((row) => row[field])).size, rows.length);
    return new Map(rows.map((row) => [row[field], row]));
  };
  const create = async (path, body) => {
    const { item } = await call(path, body);
    writes.created++;
    return item;
  };
  const action = async (path, item, event) => {
    const result = await call(
      `${path}/${item.id}/${event}`,
      { version: item.version },
      200,
    );
    writes[event === "post" ? "posted" : "confirmed"]++;
    return result.item;
  };
  const document = async (path, existing, body) => {
    const item = existing
      ? (await call(`${path}/${existing.id}`)).item
      : await create(path, body);
    assert.equal(item.creator.id, actorId);
    assert.equal(item.notes, body.notes);
    return item;
  };
  const post = async (path, item) => {
    if (item.status === "POSTED") return item;
    assert.equal(item.status, "DRAFT");
    const posted = await action(path, item, "post");
    assert.equal(posted.status, "POSTED");
    return posted;
  };
  const verifyLines = (document, expected, fields) => {
    assert.deepEqual(
      document.items
        .map(({ product, ...line }) => [
          product.id,
          ...fields.map((field) => line[field]),
        ])
        .sort(),
      expected
        .map((line) => [line.productId, ...fields.map((field) => line[field])])
        .sort(),
    );
  };
  const stock = new Map();
  const movements = [];
  const key = (warehouse, product) => warehouse + "/" + product;
  const balance = (warehouse, product) =>
    stock.get(key(warehouse, product)) ?? { qty: 0, seq: 0 };
  const move = (warehouse, product, delta, doc, type) => {
    const { qty, seq } = balance(warehouse, product);
    assert(qty + delta >= 0 && delta !== 0);
    stock.set(key(warehouse, product), { qty: qty + delta, seq: seq + 1 });
    movements.push([
      key(warehouse, product),
      seq + 1,
      quantity(delta),
      quantity(qty),
      quantity(qty + delta),
      doc.id,
      type,
    ]);
  };

  phase = "master data";
  const collection = {};
  for (const [kind, data] of Object.entries(master)) {
    const path = "/" + kind;
    const existing = await lookup(path, "code");
    collection[kind] = new Map();
    for (const body of data) {
      const item = existing.get(body.code) ?? (await create(path, body));
      assert.equal(item.name, body.name);
      assert(item.isActive);
      collection[kind].set(body.code, item.id);
    }
    counts[kind] = data.length;
  }
  const masterId = (kind, index) =>
    collection[kind].get(master[kind][index].code);
  const productIds = [];
  const productRows = await lookup("/products", "sku");
  for (const { category, unit, ...record } of products) {
    const body = {
      ...record,
      categoryId: masterId("categories", category),
      unitId: masterId("units", unit),
    };
    const item = productRows.get(body.sku) ?? (await create("/products", body));
    for (const field of [
      "name",
      "purchasePrice",
      "sellingPrice",
      "minimumStock",
    ])
      assert.equal(item[field], body[field]);
    assert(
      item.isActive &&
        item.category.id === body.categoryId &&
        item.unit.id === body.unitId,
    );
    productIds.push(item.id);
  }
  counts.products = productIds.length;
  console.log("Portfolio master data ready", JSON.stringify(counts));

  phase = "opening stock";
  const adjustPath = "/inventory/adjustments";
  const adjustments = await lookup(adjustPath, "notes");
  const warehouses = master.warehouses.map((_, index) =>
    masterId("warehouses", index),
  );
  counts.openingStock = 0;
  for (const [index, warehouseId] of warehouses.entries()) {
    for (let start = 0; start < products.length; start += 12) {
      const lines = productIds
        .slice(start, start + 12)
        .map((productId, line) => {
          const number = start + line;
          const amount =
            number % 4 === 3 ? 4 + index : 96 + (number % 6) * 11 + index * 7;
          return { productId, countedQuantity: quantity(amount) };
        });
      const notes = tagged("OPEN", counts.openingStock++);
      const item = await document(adjustPath, adjustments.get(notes), {
        warehouseId,
        operationType: "OPENING_STOCK",
        notes,
        reason: "Persediaan awal jaringan distribusi demo",
        items: lines,
      });
      assert.equal(item.warehouse.id, warehouseId);
      assert.equal(item.operationType, "OPENING_STOCK");
      verifyLines(item, lines, ["countedQuantity"]);
      const doc = await post(adjustPath, item);
      for (const { productId, countedQuantity } of lines)
        move(
          warehouseId,
          productId,
          Number(countedQuantity),
          doc,
          "OPENING_STOCK",
        );
    }
  }

  const totals = {};
  for (const [side, entries] of Object.entries(orders)) {
    phase = side;
    const route = routes[side];
    const existingOrders = await lookup(route.orders, "notes");
    const existingFulfillment = await lookup(route.fulfillment, "notes");
    const values = { ordered: 0n, posted: 0n, outstanding: 0n };
    const statuses = Object.fromEntries(
      route.states.map((state) => [state, 0]),
    );
    counts[side] = { statuses, posted: 0 };
    for (const row of entries) {
      const isPurchase = side === "purchase";
      const warehouseId = warehouses[row.warehouse];
      const partyId = masterId(
        isPurchase ? "suppliers" : "customers",
        row.party,
      );
      const productId = productIds[row.product];
      const product = products[row.product];
      const price = isPurchase ? product.purchasePrice : product.sellingPrice;
      const notes = tagged(isPurchase ? "PO" : "SO", row.index);
      const orderedQuantity = quantity(row.ordered);
      let order = await document(route.orders, existingOrders.get(notes), {
        warehouseId,
        [route.party + "Id"]: partyId,
        orderDate: row.date,
        notes,
        items: [{ productId, orderedQuantity, unitPrice: price }],
      });
      assert(
        order.warehouse.id === warehouseId && order[route.party].id === partyId,
      );
      assert.equal(order.orderDate, row.date);
      assert.deepEqual(
        order.items.map((item) => [
          item.product.id,
          item.orderedQuantity,
          item.unitPrice,
        ]),
        [[productId, orderedQuantity, price]],
      );
      if (order.status === "DRAFT")
        order = await action(route.orders, order, "confirm");
      const amount = [0, Math.floor(row.ordered / 2), row.ordered][
        row.fulfillment
      ];
      if (amount) {
        const marker = tagged(isPurchase ? "GR" : "GI", row.index);
        const item = await document(
          route.fulfillment,
          existingFulfillment.get(marker),
          {
            [route.parent]: order.id,
            deliveryRef: marker,
            notes: marker,
            items: [{ productId, [route.units]: quantity(amount) }],
          },
        );
        assert.equal(item.order.id, order.id);
        assert.deepEqual(
          item.items.map((line) => [line.product.id, line[route.units]]),
          [[productId, quantity(amount)]],
        );
        const doc = await post(route.fulfillment, item);
        move(
          warehouseId,
          productId,
          isPurchase ? amount : -amount,
          doc,
          isPurchase ? "PURCHASE_RECEIPT" : "SALES_ISSUE",
        );
        counts[side].posted++;
      }
      values.ordered += BigInt(row.ordered) * cents(price);
      values.posted += BigInt(amount) * cents(price);
      values.outstanding += BigInt(row.ordered - amount) * cents(price);
      totals[side] = values;
      statuses[route.states[row.fulfillment]]++;
    }
    const actual = await lookup(route.orders, "notes");
    assert.equal(actual.size, entries.length);
    for (const row of entries) {
      const notes = tagged(side === "purchase" ? "PO" : "SO", row.index);
      assert.equal(actual.get(notes)?.status, route.states[row.fulfillment]);
    }
    assert.equal(
      (await lookup(route.fulfillment, "notes")).size,
      counts[side].posted,
    );
    console.log(`Portfolio ${side} ready`, JSON.stringify(counts[side]));
  }

  phase = "transfers and stock counts";
  const transferPath = "/inventory/transfers";
  const transfers = await lookup(transferPath, "notes");
  counts.transfers = 4;
  for (let index = 0; index < counts.transfers; index++) {
    const sourceWarehouseId = warehouses[index % 3];
    const destinationWarehouseId = warehouses[(index + 1) % 3];
    const productId = productIds[index * 4];
    const amount = 8 + index;
    const notes = tagged("TR", index);
    const item = await document(transferPath, transfers.get(notes), {
      sourceWarehouseId,
      destinationWarehouseId,
      notes,
      items: [{ productId, quantity: quantity(amount) }],
    });
    assert(
      item.sourceWarehouse.id === sourceWarehouseId &&
        item.destinationWarehouse.id === destinationWarehouseId,
    );
    verifyLines(
      item,
      [{ productId, quantity: quantity(amount) }],
      ["quantity"],
    );
    const doc = await post(transferPath, item);
    move(sourceWarehouseId, productId, -amount, doc, "STOCK_TRANSFER");
    move(destinationWarehouseId, productId, amount, doc, "STOCK_TRANSFER");
  }
  counts.adjustments = 3;
  for (let index = 0; index < counts.adjustments; index++) {
    const warehouseId = warehouses[index];
    const productId = productIds[index * 4 + 1];
    const delta = [2, -1, 3][index];
    const { qty, seq } = balance(warehouseId, productId);
    const notes = tagged("ADJ", index);
    const item = await document(adjustPath, adjustments.get(notes), {
      warehouseId,
      notes,
      reason: "Selisih hitung fisik rak demo",
      operationType: "STOCK_ADJUSTMENT",
      items: [
        {
          productId,
          expectedQuantity: quantity(qty),
          expectedSequence: seq,
          countedQuantity: quantity(qty + delta),
        },
      ],
    });
    assert.equal(item.warehouse.id, warehouseId);
    assert.equal(item.operationType, "STOCK_ADJUSTMENT");
    verifyLines(
      item,
      [
        {
          productId,
          expectedQuantity: quantity(qty),
          expectedSequence: seq,
          countedQuantity: quantity(qty + delta),
        },
      ],
      ["expectedQuantity", "expectedSequence", "countedQuantity"],
    );
    const doc = await post(adjustPath, item);
    move(warehouseId, productId, delta, doc, "STOCK_ADJUSTMENT");
  }
  assert.equal(
    (await lookup(adjustPath, "notes")).size,
    counts.adjustments + counts.openingStock,
  );
  assert.equal((await lookup(transferPath, "notes")).size, counts.transfers);

  phase = "stock reconciliation";
  const actualBalances = [];
  const actualMovements = [];
  for (const warehouseId of warehouses) {
    for (const row of await list("/inventory/balances", { warehouseId }))
      actualBalances.push([
        key(warehouseId, row.product.id),
        row.quantityOnHand,
        row.postingSequence,
      ]);
    for (const row of await list("/inventory/movements", { warehouseId })) {
      assert.equal(row.actor.id, actorId);
      actualMovements.push([
        key(warehouseId, row.product.id),
        row.postingSequence,
        row.quantityDelta,
        row.quantityBefore,
        row.quantityAfter,
        row.referenceId,
        row.referenceType,
      ]);
    }
  }
  assert.deepEqual(
    actualBalances.sort(),
    [...stock].map(([id, { qty, seq }]) => [id, quantity(qty), seq]).sort(),
  );
  assert.deepEqual(actualMovements.sort(), movements.sort());

  phase = "financial reconciliation";
  const period = new URLSearchParams({ startDate: date(-28), endDate: today });
  const summary = await call("/finance/summary?" + period);
  const dashboard = await call("/dashboard?" + period);
  assert.equal(summary.currency, "IDR");
  assert.equal(summary.timezone, "Asia/Jakarta");
  // Finance is organization-wide. Prove exclusivity before comparing to fixture totals.
  const {
    rows: [scope],
  } = await db.query(
    `
    SELECT NOT EXISTS (SELECT FROM stockify.purchase_order WHERE created_by IS DISTINCT FROM $1)
      AND NOT EXISTS (SELECT FROM stockify.sales_order WHERE created_by IS DISTINCT FROM $1)
      AND NOT EXISTS (SELECT FROM stockify.goods_receipt WHERE created_by IS DISTINCT FROM $1)
      AND NOT EXISTS (SELECT FROM stockify.goods_issue WHERE created_by IS DISTINCT FROM $1) AS isolated
  `,
    [actorId],
  );
  assert(
    scope.isolated,
    "Portfolio totals cannot represent the organization-wide summary",
  );
  const finance = {};
  for (const [side, { ordered, posted, outstanding }] of Object.entries(
    totals,
  )) {
    const postedField = routes[side].value;
    finance[side] = {
      orderValue: money(ordered),
      [postedField]: money(posted),
      outstandingValue: money(outstanding),
    };
    assert.deepEqual(dashboard.financial[side], summary[side]);
    for (const [field, value] of Object.entries(finance[side]))
      assert.equal(summary[side][field], value);
    const trend = dashboard.financial.trend[side];
    assert.equal(
      trend.reduce((total, row) => total + cents(row.value), 0n),
      posted,
    );
  }
  assert(dashboard.lowStock.total > 0 && dashboard.recent.length > 0);
  console.log(
    JSON.stringify({
      counts,
      writes,
      balances: stock.size,
      movements: movements.length,
      finance,
      lowStock: dashboard.lowStock.total,
      recent: dashboard.recent.length,
      period: summary.period,
    }),
  );
}

try {
  assert.equal(process.argv.length, 3);
  await withProduction(process.argv[2], seed);
} catch (error) {
  // Never emit errors, HTTP bodies, credential values or assertion operands.
  const code = /^[A-Za-z0-9_]+$/.test(error.code ?? "")
    ? error.code
    : error.name;
  const where = error.stack?.match(/\b(?:seed|production)\.mjs:\d+:\d+/)?.[0];
  console.error(JSON.stringify({ failed: phase, code, where }));
  process.exitCode = 1;
}
