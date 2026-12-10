import assert from "node:assert/strict";
import console from "node:console";
import { URLSearchParams } from "node:url";

const po = "/purchasing/orders";
const gr = "/purchasing/receipts";
const so = "/sales/orders";
const gi = "/sales/issues";
const transfers = "/inventory/transfers";
const adjustments = "/inventory/adjustments";
const moneyFields =
  /"(?:unitPrice|subtotal|totalAmount|sellingPrice|purchasePrice|cost|unitCost)"/i;
const costFields = /"(?:purchasePrice|cost|unitCost)"/i;

export async function runScenarios({
  request,
  simultaneous,
  users,
  prefix,
  browserOnly,
  snapshotOnly,
  includeBrowser,
  setStage,
}) {
  const scenario = {};
  const write = async (
    path,
    body,
    role = "ADMIN",
    expected = 201,
    method = "POST",
  ) => (await request(path, { role, method, body, expected })).data.item;
  const read = async (path, role = "ADMIN", expected = 200) =>
    (await request(path, { role, expected })).data;
  const action = (path, doc, key, role = "WAREHOUSE", expected = 200) =>
    request(path + "/" + doc.id + "/" + key, {
      role,
      method: "POST",
      body: { version: doc.version },
      expected,
    });
  const update = (path, body, expected = 200, role = "ADMIN") =>
    write(path, body, role, expected, "PATCH");
  const close = async (path, doc, key, role) =>
    (await action(path, doc, key, role)).data.item;
  const detail = async (path, doc, role) =>
    (await read(path + "/" + doc.id, role)).item;
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  setStage("master fixture D03");
  const category = await write("/categories", {
    code: prefix + "CAT",
    name: "Kategori Uji D03",
  });
  const unit = await write("/units", {
    code: prefix + "PCS",
    name: "Satuan Uji D03",
  });
  const alternate = await write("/units", {
    code: prefix + "PACK",
    name: "Kemasan Uji D03",
  });
  const supplier = await write("/suppliers", {
    code: prefix + "SUP",
    name: "Pemasok " + prefix,
  });
  const customer = await write("/customers", {
    code: prefix + "CUS",
    name: "Pelanggan " + prefix,
  });
  const main = await write("/warehouses", {
    code: prefix + "MAIN",
    name: "Gudang Utama Uji",
  });
  const branch = await write("/warehouses", {
    code: prefix + "BRANCH",
    name: "Gudang Cabang Uji",
  });
  const createProduct = (code) =>
    write("/products", {
      sku: prefix + code,
      name: "Produk Uji " + code,
      categoryId: category.id,
      unitId: unit.id,
      purchasePrice: "12.10",
      sellingPrice: "25.20",
      minimumStock: "4.000",
    });
  const orderBody = (
    product,
    warehouse,
    quantity,
    partnerKey,
    partnerId,
    price,
  ) => ({
    [partnerKey]: partnerId,
    warehouseId: warehouse.id,
    orderDate: date,
    notes: prefix + "pesanan",
    items: [
      { productId: product.id, orderedQuantity: quantity, unitPrice: price },
    ],
  });
  const purchase = (p, w, q) =>
    write(
      po,
      orderBody(p, w, q, "supplierId", supplier.id, "12.10"),
      "PURCHASING",
    );
  const sale = (p, w, q, role = "SALES") =>
    write(so, orderBody(p, w, q, "customerId", customer.id, "25.20"), role);
  const receipt = (order, p, quantity) =>
    write(
      gr,
      {
        purchaseOrderId: order.id,
        deliveryRef: prefix + "GR",
        items: [{ productId: p.id, receivedQuantity: quantity }],
      },
      "WAREHOUSE",
    );
  const issue = (order, p, quantity) =>
    write(
      gi,
      {
        salesOrderId: order.id,
        deliveryRef: prefix + "GI",
        items: [{ productId: p.id, issuedQuantity: quantity }],
      },
      "WAREHOUSE",
    );
  const transfer = (p, quantity) =>
    write(
      transfers,
      {
        sourceWarehouseId: main.id,
        destinationWarehouseId: branch.id,
        notes: prefix + "transfer",
        items: [{ productId: p.id, quantity }],
      },
      "WAREHOUSE",
    );
  async function quantity(p, w) {
    const { items } = await read(
      "/inventory/balances?" +
        new URLSearchParams({ productId: p.id, warehouseId: w.id }),
    );
    assert(items.length <= 1);
    return items[0]
      ? [items[0].quantityOnHand, items[0].postingSequence]
      : ["0.000", 0];
  }
  const ledger = async (p, extra = {}) =>
    (
      await read(
        "/inventory/movements?" +
          new URLSearchParams({ productId: p.id, pageSize: "50", ...extra }),
      )
    ).items;
  const movements = (p, type, doc) =>
    ledger(p, { referenceType: type, referenceId: doc.id });
  async function adjust(p, w, countedQuantity, reason) {
    const [expectedQuantity, expectedSequence] = await quantity(p, w);
    return write(
      adjustments,
      {
        operationType: "STOCK_ADJUSTMENT",
        warehouseId: w.id,
        reason,
        items: [
          {
            productId: p.id,
            countedQuantity,
            expectedQuantity,
            expectedSequence,
          },
        ],
      },
      "WAREHOUSE",
    );
  }
  const opening = (p, w, countedQuantity) =>
    write(
      adjustments,
      {
        operationType: "OPENING_STOCK",
        warehouseId: w.id,
        reason: prefix + "stok awal",
        items: [{ productId: p.id, countedQuantity }],
      },
      "WAREHOUSE",
    );
  const checkStock = async (name, p, expected) => {
    const first = await quantity(p, main),
      second = await quantity(p, branch);
    const count = (await ledger(p)).length;
    const actual = [first[0], second[0], count];
    assert.deepEqual(actual, expected);
    console.log(
      "PASS " +
        name +
        " expected=" +
        expected.join("/") +
        " actual=" +
        actual.join("/"),
    );
  };
  const compareLine = (line, field, values) => {
    assert.deepEqual(
      [line.orderedQuantity, line[field], line.remainingQuantity],
      values,
    );
  };
  const changeUnit = (p, newUnit, expected) =>
    update("/products/" + p.id, { unitId: newUnit.id }, expected);

  async function verifyStaleAfterReceipt(p) {
    setStage("snapshot kedaluwarsa setelah receipt");
    const count = await adjust(
      p,
      main,
      "4.000",
      prefix + "Hitung fisik sebelum GR",
    );
    const order = await close(
      po,
      await purchase(p, main, "5.000"),
      "confirm",
      "PURCHASING",
    );
    const posted = await close(gr, await receipt(order, p, "5.000"), "post");
    const current = await quantity(p, main);
    const conflict = await action(adjustments, count, "post", "WAREHOUSE", 409);
    assert.match(conflict.data.error, /saldo stok berubah/i);
    assert.deepEqual(await quantity(p, main), current);
    assert.equal((await detail(adjustments, count)).status, "DRAFT");
    assert.deepEqual(await movements(p, "STOCK_ADJUSTMENT", count), []);
    assert.equal(
      (await movements(p, "PURCHASE_RECEIPT", posted))[0].postingSequence,
      current[1],
    );
    console.log(
      "PASS snapshot kedaluwarsa setelah GR, HTTP 409, receipt terposting, saldo " +
        current[0] +
        " dan sequence " +
        current[1] +
        " tetap, adjustment DRAFT tanpa movement.",
    );
  }

  if (snapshotOnly) {
    await verifyStaleAfterReceipt(await createProduct("STALE"));
    return { warehouses: [main.id, branch.id] };
  }

  if (!browserOnly) {
    setStage("integrated scenario PO 100 ke stok akhir 48");
    const p = await createProduct("INTEGRASI");
    await checkStock("Awal 0/0", p, ["0.000", "0.000", 0]);
    const orderDraft = await purchase(p, main, "100.000");
    assert.equal(orderDraft.status, "DRAFT");
    await checkStock("PO draf", p, ["0.000", "0.000", 0]);
    const order = await close(po, orderDraft, "confirm", "PURCHASING");
    assert.equal(order.status, "CONFIRMED");
    assert.equal(order.confirmer.id, users.PURCHASING.id);
    await checkStock("1 PO CONFIRMED", p, ["0.000", "0.000", 0]);
    assert.deepEqual(await ledger(p), []);
    await changeUnit(p, alternate, 409);
    await changeUnit(p, unit, 200);

    const firstDraft = await receipt(order, p, "60.000");
    await action(gr, firstDraft, "post", "PURCHASING", 403);
    const receipt60 = await close(gr, firstDraft, "post");
    const posted60 = (await movements(p, "PURCHASE_RECEIPT", receipt60))[0];
    assert.equal(receipt60.items[0].movement.id, posted60.id);
    assert.equal(receipt60.items[0].movement.operationId, posted60.operationId);
    assert.equal(receipt60.order.id, order.id);
    assert.equal(receipt60.poster.id, users.WAREHOUSE.id);
    let received = await detail(po, order);
    assert.equal(received.status, "PARTIALLY_RECEIVED");
    compareLine(received.items[0], "receivedQuantity", [
      "100.000",
      "60.000",
      "40.000",
    ]);
    await checkStock("2 GR 60, PO PARTIALLY_RECEIVED", p, [
      "60.000",
      "0.000",
      1,
    ]);

    const receipt40 = await close(
      gr,
      await receipt(order, p, "40.000"),
      "post",
    );
    received = await detail(po, order, "MANAGER");
    assert.equal(received.status, "RECEIVED");
    compareLine(received.items[0], "receivedQuantity", [
      "100.000",
      "100.000",
      "0.000",
    ]);
    assert.deepEqual(
      received.receipts.map((row) => row.id).sort(),
      [receipt60.id, receipt40.id].sort(),
    );
    await checkStock("3 GR 40, PO RECEIVED", p, ["100.000", "0.000", 2]);

    const moved = await close(transfers, await transfer(p, "30.000"), "post");
    const pair = await movements(p, "STOCK_TRANSFER", moved);
    assert.deepEqual(pair.map((row) => row.quantityDelta).sort(), [
      "-30.000",
      "30.000",
    ]);
    assert.equal(moved.sourceWarehouse.id, main.id);
    assert.equal(moved.destinationWarehouse.id, branch.id);
    assert.equal(moved.poster.id, users.WAREHOUSE.id);
    await checkStock("4 transfer 30", p, ["70.000", "30.000", 4]);

    const salesDraft = await sale(p, main, "50.000");
    assert.equal(salesDraft.status, "DRAFT");
    await checkStock("SO draf", p, ["70.000", "30.000", 4]);
    const sales = await close(so, salesDraft, "confirm", "SALES");
    assert.equal(sales.status, "CONFIRMED");
    assert.equal(sales.confirmer.id, users.SALES.id);
    await checkStock("5 SO CONFIRMED", p, ["70.000", "30.000", 4]);
    assert.equal(sales.items[0].availableQuantity, "70.000");
    await update("/products/" + p.id, {
      purchasePrice: "13.44",
      sellingPrice: "99.11",
    });

    const issueDraft = await issue(sales, p, "20.000");
    await action(gi, issueDraft, "post", "SALES", 403);
    const issue20 = await close(gi, issueDraft, "post");
    const posted20 = (await movements(p, "SALES_ISSUE", issue20))[0];
    assert.equal(issue20.items[0].movement.id, posted20.id);
    assert.equal(issue20.order.id, sales.id);
    let fulfilled = await detail(so, sales, "SALES");
    assert.equal(fulfilled.status, "PARTIALLY_FULFILLED");
    compareLine(fulfilled.items[0], "issuedQuantity", [
      "50.000",
      "20.000",
      "30.000",
    ]);
    await checkStock("6 GI 20, SO PARTIALLY_FULFILLED", p, [
      "50.000",
      "30.000",
      5,
    ]);
    const issue30 = await close(gi, await issue(sales, p, "30.000"), "post");
    fulfilled = await detail(so, sales, "MANAGER");
    assert.equal(fulfilled.status, "FULFILLED");
    compareLine(fulfilled.items[0], "issuedQuantity", [
      "50.000",
      "50.000",
      "0.000",
    ]);
    assert.deepEqual(
      fulfilled.issues.map((row) => row.id).sort(),
      [issue20.id, issue30.id].sort(),
    );
    await checkStock("7 GI 30, SO FULFILLED", p, ["20.000", "30.000", 6]);

    const corrected = await close(
      adjustments,
      await adjust(
        p,
        branch,
        "28.000",
        prefix + "Hitung fisik setelah transfer " + moved.id,
      ),
      "post",
    );
    assert.equal(
      (await movements(p, "STOCK_ADJUSTMENT", corrected))[0].quantityDelta,
      "-2.000",
    );
    await checkStock("8 penyesuaian 30 ke 28, total 48", p, [
      "20.000",
      "28.000",
      7,
    ]);
    assert.equal((await detail(so, sales)).status, "FULFILLED");
    assert.equal((await detail(po, order)).status, "RECEIVED");
    scenario.mainProduct = p;
    scenario.core = { order, sales, moved, corrected };
    console.log(
      "PASS jejak PO↔GR, SO↔GI, transfer berpasangan, koreksi dengan referensi dan tanpa perubahan fulfillment.",
    );

    setStage("RBAC dan histori lintas modul");
    for (const [path, doc] of [
      [po, order],
      [gr, receipt40],
      [so, sales],
      [gi, issue30],
    ]) {
      assert.doesNotMatch(
        JSON.stringify(await detail(path, doc, "WAREHOUSE")),
        moneyFields,
      );
      await read(path + "/" + doc.id, "MANAGER");
    }
    for (const [path, doc, role] of [
      [po, order, "WAREHOUSE"],
      [so, sales, "WAREHOUSE"],
      [gr, receipt40, "MANAGER"],
      [gi, issue30, "MANAGER"],
    ]) {
      await update(path + "/" + doc.id, {}, 403, role);
    }
    await read(po + "/" + order.id, "SALES", 403);
    await read(so + "/" + sales.id, "PURCHASING", 403);
    await request("/inventory/movements", {
      role: "PURCHASING",
      expected: 403,
    });
    await request("/inventory/movements", { role: "SALES", expected: 403 });
    assert.doesNotMatch(
      JSON.stringify(await read("/products/" + p.id, "SALES")),
      costFields,
    );
    assert.doesNotMatch(
      JSON.stringify(await detail(gi, issue30, "SALES")),
      costFields,
    );
    assert.equal(
      (await detail(po, order, "MANAGER")).items[0].unitPrice,
      "12.10",
    );
    assert.equal(
      (await detail(so, sales, "MANAGER")).items[0].unitPrice,
      "25.20",
    );
    assert.equal(
      (await detail(gr, receipt40, "MANAGER")).items[0].unitName,
      unit.name,
    );
    assert.equal(
      (await detail(gi, issue30, "MANAGER")).items[0].unitCode,
      unit.code,
    );
    await action(transfers, moved, "cancel", "WAREHOUSE", 409);
    await action(adjustments, corrected, "cancel", "WAREHOUSE", 409);
    await action(gr, receipt40, "cancel", "WAREHOUSE", 409);
    await action(gi, issue30, "cancel", "WAREHOUSE", 409);
    await update("/products/" + p.id, { isActive: false }, 409);
    await update("/warehouses/" + branch.id, { isActive: false }, 409);
    console.log(
      "PASS RBAC lintas modul, proyeksi finansial bersarang, immutable posting, harga/satuan historis, serta deaktivasi dengan stok positif ditolak.",
    );

    setStage("satuan dasar, stock-only dan confirmed SO");
    const history = await createProduct("HISTORI");
    assert.equal(
      (await changeUnit(history, alternate, 200)).unitId,
      alternate.id,
    );
    await close(adjustments, await opening(history, main, "1.000"), "post");
    await close(
      adjustments,
      await adjust(history, main, "0.000", prefix + "Hitung fisik nol"),
      "post",
    );
    assert.deepEqual(await quantity(history, main), ["0.000", 2]);
    await changeUnit(history, unit, 409);
    const onlySales = await createProduct("SO-ONLY");
    const salesOnly = await close(
      so,
      await sale(onlySales, branch, "2.000", "ADMIN"),
      "confirm",
      "ADMIN",
    );
    assert.equal(salesOnly.confirmer.id, users.ADMIN.id);
    assert.deepEqual(await ledger(onlySales), []);
    await changeUnit(onlySales, alternate, 409);
    const cancelledIssue = await issue(salesOnly, onlySales, "1.000");
    assert.equal(
      (await close(gi, cancelledIssue, "cancel")).status,
      "CANCELLED",
    );
    assert.deepEqual(
      await movements(onlySales, "SALES_ISSUE", cancelledIssue),
      [],
    );
    console.log(
      "PASS perubahan satuan sebelum histori, penolakan setelah PO/SO terkonfirmasi tanpa saldo dan setelah movement walau stok nol, serta GI batal tanpa movement.",
    );

    setStage("konkurensi A GI dan transfer");
    const a = await createProduct("RACE-A");
    await close(adjustments, await opening(a, main, "10.000"), "post");
    const aSO = await close(
      so,
      await sale(a, main, "7.000"),
      "confirm",
      "SALES",
    );
    const aIssue = await issue(aSO, a, "7.000");
    const aTransfer = await transfer(a, "6.000");
    const [ai, at] = await simultaneous([
      () => action(gi, aIssue, "post", "WAREHOUSE", [200, 409]),
      () => action(transfers, aTransfer, "post", "ADMIN", [200, 409]),
    ]);
    const issueWon = ai.response.status === 200;
    assert.deepEqual(
      [ai.response.status, at.response.status].sort(),
      [200, 409],
    );
    assert.match((issueWon ? at : ai).data.error, /stok tidak mencukupi/i);
    assert.deepEqual(
      (await quantity(a, main))[0],
      issueWon ? "3.000" : "4.000",
    );
    assert.deepEqual(
      (await quantity(a, branch))[0],
      issueWon ? "0.000" : "6.000",
    );
    assert.deepEqual(
      (await movements(a, "STOCK_TRANSFER", aTransfer))
        .map((row) => row.quantityDelta)
        .sort(),
      issueWon ? [] : ["-6.000", "6.000"],
    );
    assert.equal(
      (await detail(so, aSO)).status,
      issueWon ? "FULFILLED" : "CONFIRMED",
    );
    console.log(
      "PASS race A, 2 transaksi menunggu lock, pemenang " +
        (issueWon ? "GI" : "transfer") +
        ", HTTP GI/transfer " +
        ai.response.status +
        "/" +
        at.response.status +
        ".",
    );

    setStage("konkurensi B GR dan adjustment snapshot");
    const b = await createProduct("RACE-B");
    const bPO = await close(
      po,
      await purchase(b, main, "5.000"),
      "confirm",
      "PURCHASING",
    );
    const bReceipt = await receipt(bPO, b, "5.000");
    const bAdjustment = await adjust(
      b,
      main,
      "4.000",
      prefix + "Snapshot sebelum GR",
    );
    const [br, ba] = await simultaneous([
      () => action(gr, bReceipt, "post", "WAREHOUSE"),
      () => action(adjustments, bAdjustment, "post", "ADMIN", [200, 409]),
    ]);
    const adjustmentWon = ba.response.status === 200;
    const bHistory = (await ledger(b)).sort(
      (x, y) => x.postingSequence - y.postingSequence,
    );
    assert.deepEqual(
      bHistory.map((row) => [
        row.referenceType,
        row.quantityBefore,
        row.quantityAfter,
        row.postingSequence,
      ]),
      adjustmentWon
        ? [
            ["STOCK_ADJUSTMENT", "0.000", "4.000", 1],
            ["PURCHASE_RECEIPT", "4.000", "9.000", 2],
          ]
        : [["PURCHASE_RECEIPT", "0.000", "5.000", 1]],
    );
    if (!adjustmentWon) assert.match(ba.data.error, /saldo stok berubah/i);
    assert.equal(
      (await detail(adjustments, bAdjustment)).status,
      adjustmentWon ? "POSTED" : "DRAFT",
    );
    console.log(
      "PASS race B, 2 transaksi menunggu lock, urutan " +
        bHistory.map((row) => row.referenceType).join(" → ") +
        ", HTTP GR/adjustment " +
        br.response.status +
        "/" +
        ba.response.status +
        ", saldo " +
        bHistory.at(-1).quantityAfter +
        ".",
    );

    if (adjustmentWon) await verifyStaleAfterReceipt(b);

    setStage("konkurensi C GR dan GI");
    const c = await createProduct("RACE-C");
    await close(adjustments, await opening(c, main, "5.000"), "post");
    const cPO = await close(
      po,
      await purchase(c, main, "3.000"),
      "confirm",
      "PURCHASING",
    );
    const cSO = await close(
      so,
      await sale(c, main, "4.000"),
      "confirm",
      "SALES",
    );
    const cReceipt = await receipt(cPO, c, "3.000");
    const cIssue = await issue(cSO, c, "4.000");
    const [cr, ci] = await simultaneous([
      () => action(gr, cReceipt, "post", "WAREHOUSE"),
      () => action(gi, cIssue, "post", "ADMIN"),
    ]);
    assert.equal(cr.response.status, 200);
    assert.equal(ci.response.status, 200);
    const cHistory = (await ledger(c))
      .sort((x, y) => x.postingSequence - y.postingSequence)
      .slice(1);
    assert.deepEqual(
      cHistory.map((row) => row.postingSequence),
      [2, 3],
    );
    assert.equal(cHistory[0].quantityBefore, "5.000");
    assert.equal(cHistory[0].quantityAfter, cHistory[1].quantityBefore);
    assert.equal(cHistory[1].quantityAfter, "4.000");
    assert.equal((await detail(po, cPO)).status, "RECEIVED");
    assert.equal((await detail(so, cSO)).status, "FULFILLED");
    console.log(
      "PASS race C, 2 transaksi menunggu lock, urutan " +
        cHistory.map((row) => row.referenceType).join(" → ") +
        ", HTTP 200/200, saldo 4.000.",
    );
  }

  if (includeBrowser) {
    setStage("draf transaksi fixture browser");
    const p = await createProduct("CHROME");
    const order = await close(
      po,
      await purchase(p, main, "10.000"),
      "confirm",
      "PURCHASING",
    );
    const grDraft = await receipt(order, p, "10.000");
    const move = await transfer(p, "3.000");
    const sales = await close(
      so,
      await sale(p, branch, "3.000"),
      "confirm",
      "SALES",
    );
    scenario.browser = {
      p,
      order,
      grDraft,
      move,
      sales,
      main,
      branch,
      correction: scenario.core?.corrected,
    };
  }
  scenario.warehouses = [main.id, branch.id];
  return scenario;
}
