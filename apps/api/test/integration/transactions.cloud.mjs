import assert from "node:assert/strict";
import console from "node:console";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import process from "node:process";
import { setTimeout as pause } from "node:timers/promises";
import { URL } from "node:url";
import { parseEnv } from "node:util";
import pg from "pg";
import { createApp } from "../../dist/app.js";
import { createDatabase } from "../../dist/db/client.js";
import { readDatabaseUrl } from "../../dist/db/env.js";
import { hashPassword } from "../../dist/modules/auth/security.js";
import { runScenarios } from "./transaction-scenarios.mjs";
import { reconcile } from "./transaction-reconciliation.mjs";

const root = new URL("../../../../", import.meta.url);
const roles = ["ADMIN", "PURCHASING", "SALES", "WAREHOUSE", "MANAGER"];
const master = {
  warehouse: "code",
  product: "sku",
  supplier: "code",
  customer: "code",
  unit: "code",
  category: "code",
};
const documents = [
  ["goods_issue", "goods_issue_item", "issue_id"],
  ["goods_receipt", "goods_receipt_item", "receipt_id"],
  ["sales_order", "sales_order_item", "sales_order_id"],
  ["purchase_order", "purchase_order_item", "purchase_order_id"],
  ["stock_adjustment", "stock_adjustment_item", "adjustment_id"],
  ["stock_transfer", "stock_transfer_item", "transfer_id"],
];
const args = process.argv.slice(2);
const modes = ["--browser", "--browser-only", "--snapshot-only"];
if (
  !args.includes("--allow-development-fixtures") ||
  args.some(
    (arg) => arg !== "--allow-development-fixtures" && !modes.includes(arg),
  ) ||
  args.filter((arg) => modes.includes(arg)).length > 1
) {
  console.error(
    "Gunakan --allow-development-fixtures hanya setelah izin owner. Opsi --browser, --browser-only, dan --snapshot-only tersedia.",
  );
  process.exitCode = 2;
} else {
  await verify();
}

async function connect(url, role) {
  const client = new pg.Client({
    connectionString: url.href,
    connectionTimeoutMillis: 12_000,
    query_timeout: 15_000,
  });
  client.on("error", () => {});
  try {
    await client.connect();
    assert.equal(client.connection.stream.authorized, true);
    const {
      rows: [row],
    } = await client.query(
      "SELECT current_user=$1 AND current_database()='postgres' AND EXISTS (SELECT 1 FROM stockify.organization WHERE id=1 AND currency='IDR' AND timezone='Asia/Jakarta') AS ok",
      [role],
    );
    assert(row.ok);
    return client;
  } catch (error) {
    await client.end().catch(() => {});
    throw error;
  }
}

async function withConnection(url, role, operation) {
  const client = await connect(url, role);
  try {
    return await operation(client);
  } finally {
    await client.end();
  }
}

async function listen(server) {
  server.listen(0, "localhost");
  await once(server, "listening");
  return server.address().port;
}

function stop(server) {
  return new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

async function cleanup(db, prefix, users) {
  const ids = Object.values(users).map((actor) => actor.id);
  const emails = Object.values(users).map((actor) => actor.email);
  const byActor = [ids];
  const byTag = [prefix];
  await db.query("BEGIN");
  try {
    const { rows: accounts } = await db.query(
      'SELECT id,email FROM stockify."user" WHERE id=ANY($1::uuid[]) OR email=ANY($2::text[])',
      [ids, emails],
    );
    assert(
      accounts.every((row) =>
        Object.values(users).some(
          (actor) => actor.id === row.id && actor.email === row.email,
        ),
      ),
    );
    const { rows: warehouses } = await db.query(
      "SELECT id FROM stockify.warehouse WHERE organization_id=1 AND left(code,length($1))=$1",
      byTag,
    );
    const byWarehouse = [warehouses.map((row) => row.id)];
    const counts = { master: 0, documents: 0, lines: 0 };
    for (const table of ["stock_movement", "inventory_balance"]) {
      counts[table] = (
        await db.query(
          "DELETE FROM stockify." +
            table +
            " WHERE organization_id=1 AND warehouse_id=ANY($1::uuid[])",
          byWarehouse,
        )
      ).rowCount;
    }
    for (const [header, line, key] of documents) {
      counts.lines += (
        await db.query(
          "DELETE FROM stockify." +
            line +
            " i USING stockify." +
            header +
            " d WHERE i.organization_id=d.organization_id AND i." +
            key +
            "=d.id AND d.organization_id=1 AND d.created_by=ANY($1::uuid[])",
          byActor,
        )
      ).rowCount;
      counts.documents += (
        await db.query(
          "DELETE FROM stockify." +
            header +
            " WHERE organization_id=1 AND created_by=ANY($1::uuid[])",
          byActor,
        )
      ).rowCount;
    }
    for (const [table, field] of Object.entries(master)) {
      counts.master += (
        await db.query(
          "DELETE FROM stockify." +
            table +
            " WHERE organization_id=1 AND left(" +
            field +
            ",length($1))=$1",
          byTag,
        )
      ).rowCount;
    }
    counts.sessions = (
      await db.query(
        'DELETE FROM stockify.session s USING stockify."user" u WHERE u.organization_id=1 AND u.id=s.user_id AND u.id=ANY($1::uuid[])',
        byActor,
      )
    ).rowCount;
    counts.accounts = (
      await db.query(
        'DELETE FROM stockify."user" WHERE organization_id=1 AND id=ANY($1::uuid[]) AND email=ANY($2::text[])',
        [ids, emails],
      )
    ).rowCount;
    await db.query("COMMIT");

    const checks = [
      ...documents.map(([table]) => [
        "SELECT 1 FROM stockify." + table + " WHERE created_by=ANY($1::uuid[])",
        byActor,
      ]),
      ...Object.entries(master).map(([table, field]) => [
        "SELECT 1 FROM stockify." +
          table +
          " WHERE left(" +
          field +
          ",length($1))=$1",
        byTag,
      ]),
      ...["stock_movement", "inventory_balance"].map((table) => [
        "SELECT 1 FROM stockify." +
          table +
          " WHERE warehouse_id=ANY($1::uuid[])",
        byWarehouse,
      ]),
      ["SELECT 1 FROM stockify.session WHERE user_id=ANY($1::uuid[])", byActor],
      [
        'SELECT 1 FROM stockify."user" WHERE id=ANY($1::uuid[]) OR email=ANY($2::text[])',
        [ids, emails],
      ],
    ];
    for (const [sql, params] of checks)
      assert.equal((await db.query(sql + " LIMIT 1", params)).rowCount, 0);
    console.log("PASS cleanup, residual nol " + JSON.stringify(counts));
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

async function verify() {
  const prefix = "D03-" + randomBytes(8).toString("hex").toUpperCase() + "-";
  const users = Object.fromEntries(
    roles.map((role) => [
      role,
      {
        id: randomUUID(),
        name: "Uji " + role,
        email: prefix.toLowerCase() + role.toLowerCase() + "@example.test",
        password: randomBytes(32).toString("base64url"),
      },
    ]),
  );
  const browser = args.includes("--browser") || args.includes("--browser-only");
  let stage = "target dan TLS",
    api,
    db,
    adminUrl,
    createFixtures = false;
  const logFailure = (error, phase) => {
    const code = /^(ERR_[A-Z_]+|P\d{4}|[0-9A-Z]{5})$/.test(error?.code ?? "")
      ? " " + error.code
      : "";
    const response = /^HTTP (GET|POST|PATCH) [a-z-]+ [0-9/]+ -> [0-9]+$/.test(
      error?.message ?? "",
    )
      ? " " + error.message
      : "";
    const line = String(error?.stack ?? "").match(
      /(?:transaction-scenarios|transactions\.cloud|transaction-reconciliation|transaction-browser)\.mjs:(\d+)/,
    )?.[0];
    console.error(
      "FAIL " +
        phase +
        code +
        response +
        (line ? " (" + line + ")" : "") +
        ". Detail sensitif disembunyikan.",
    );
    process.exitCode = 1;
  };
  try {
    const env = parseEnv(readFileSync(new URL("apps/api/.env", root), "utf8"));
    adminUrl = new URL(readDatabaseUrl("migration", env));
    const runtimeUrl = new URL(readDatabaseUrl("runtime", env));
    assert.match(
      adminUrl.hostname,
      /^aws-\d+-ap-northeast-1\.pooler\.supabase\.com$/,
    );
    assert.equal(adminUrl.hostname, runtimeUrl.hostname);
    assert(
      adminUrl.searchParams
        .get("sslrootcert")
        ?.endsWith("/.cache/supabase/stockify-erp-dev-ca.pem"),
    );
    assert.equal(
      adminUrl.searchParams.get("sslrootcert"),
      runtimeUrl.searchParams.get("sslrootcert"),
    );
    assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED, "0");
    const withAdmin = (operation) =>
      withConnection(adminUrl, "postgres", operation);
    const withRuntime = (operation) =>
      withConnection(runtimeUrl, "stockify_runtime", operation);
    await withRuntime(async (session) => {
      const {
        rows: [row],
      } = await session.query(
        "SELECT to_regclass('stockify.goods_issue') IS NOT NULL AND to_regclass('stockify.stock_transfer') IS NOT NULL AS ok",
      );
      assert(row.ok);
    });
    await withAdmin(async (session) => {
      const {
        rows: [row],
      } = await session.query(
        "SELECT migration_name FROM stockify._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name DESC LIMIT 1",
      );
      assert.equal(row.migration_name, "20261210000600_sales");
      for (const [table, field] of Object.entries(master)) {
        assert.equal(
          (
            await session.query(
              "SELECT 1 FROM stockify." +
                table +
                " WHERE left(" +
                field +
                ",length($1))=$1 LIMIT 1",
              [prefix],
            )
          ).rowCount,
          0,
        );
      }
    });
    console.log(
      "PASS identitas stockify-erp-dev, admin/runtime, CA dan TLS verify-full, skema WP-D02.",
    );
    stage = "akun fixture";
    const hashes = await Promise.all(
      roles.map((role) => hashPassword(users[role].password)),
    );
    await withAdmin(async (session) => {
      await session.query("BEGIN");
      try {
        await session.query("SET LOCAL log_parameter_max_length = 0");
        await session.query("SET LOCAL log_parameter_max_length_on_error = 0");
        for (const [index, role] of roles.entries()) {
          const actor = users[role];
          await session.query(
            'INSERT INTO stockify."user" (id,organization_id,email,name,password_hash,role) VALUES ($1,1,$2,$3,$4,$5)',
            [actor.id, actor.email, actor.name, hashes[index], role],
          );
        }
        createFixtures = true;
        await session.query("COMMIT");
      } catch (error) {
        await session.query("ROLLBACK").catch(() => {});
        throw error;
      }
    });
    stage = "API liveness/readiness";
    const webProbe = createServer();
    const webPort = await listen(webProbe);
    await stop(webProbe);
    const origin = "http://localhost:" + webPort;
    db = createDatabase(runtimeUrl.href);
    api = createServer(createApp(origin, () => db.$queryRaw`SELECT 1`, db));
    const apiBase = "http://localhost:" + (await listen(api));
    async function request(
      path,
      { role, method = "GET", body, expected = 200 } = {},
    ) {
      const response = await globalThis.fetch(apiBase + "/api" + path, {
        method,
        headers: {
          Origin: origin,
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(role && users[role].cookie ? { Cookie: users[role].cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: globalThis.AbortSignal.timeout(32_000),
      });
      const allowed = [expected].flat();
      if (!allowed.includes(response.status))
        throw Error(
          "HTTP " +
            method +
            " " +
            path.split("/")[1] +
            " " +
            allowed.join("/") +
            " -> " +
            response.status,
        );
      return { response, data: await response.json() };
    }
    await request("/health");
    await request("/ready");
    for (const actor of Object.values(users)) {
      const { response } = await request("/auth/login", {
        method: "POST",
        body: { email: actor.email, password: actor.password },
      });
      actor.cookie = response.headers.get("set-cookie")?.split(";")[0];
      assert(actor.cookie);
    }
    console.log("PASS HTTP 200 /health dan /ready, login lima peran.");
    const context = {
      request,
      users,
      prefix,
      includeBrowser: browser,
      simultaneous: (requests) =>
        simultaneous(withAdmin, withRuntime, requests),
      browserOnly: args.includes("--browser-only"),
      snapshotOnly: args.includes("--snapshot-only"),
      setStage: (value) => {
        stage = value;
      },
    };
    const data = await runScenarios(context);
    stage = "rekonsiliasi sebelum Chrome";
    if (!context.browserOnly)
      await withAdmin((session) => reconcile(session, data, users));
    if (browser) {
      stage = "Chrome lintas modul";
      const { runBrowser } = await import("./transaction-browser.mjs");
      await runBrowser({
        ...data.browser,
        users,
        prefix,
        root,
        web: origin,
        webPort,
        api: apiBase,
      });
      stage = "rekonsiliasi setelah Chrome";
      await withAdmin((session) => reconcile(session, data, users));
    }
  } catch (error) {
    logFailure(error, stage);
  } finally {
    try {
      if (api?.listening) {
        const port = api.address().port;
        const deadline = globalThis.setTimeout(
          () => api.closeAllConnections(),
          8_000,
        );
        try {
          await stop(api);
        } finally {
          globalThis.clearTimeout(deadline);
        }
        await assert.rejects(
          globalThis.fetch("http://localhost:" + port + "/api/health", {
            signal: globalThis.AbortSignal.timeout(1500),
          }),
        );
      }
      await db?.$disconnect();
      if (api)
        console.log(
          "PASS API uji berhenti, listener tertutup, Prisma terputus.",
        );
    } catch (error) {
      logFailure(error, "penghentian API");
    }
    if (createFixtures) {
      try {
        await withConnection(adminUrl, "postgres", (session) =>
          cleanup(session, prefix, users),
        );
      } catch (error) {
        logFailure(error, "cleanup fixture");
      }
    }
  }
}

async function simultaneous(withAdmin, withRuntime, requests) {
  return withAdmin((gate) =>
    withRuntime(async (observer) => {
      await gate.query("BEGIN");
      let pending, waiting;
      try {
        await gate.query("SELECT pg_advisory_xact_lock(873153105,1)");
        pending = Promise.allSettled(requests.map((run) => run()));
        const expires = Date.now() + 3500;
        do {
          const {
            rows: [row],
          } = await observer.query(
            "SELECT count(*)::integer AS n FROM pg_stat_activity WHERE usename=current_user AND pid<>pg_backend_pid() AND xact_start IS NOT NULL AND query LIKE $1",
            ["%pg_try_advisory_xact_lock(%"],
          );
          waiting = row.n;
          if (waiting < requests.length) await pause(30);
        } while (waiting < requests.length && Date.now() < expires);
      } finally {
        await gate.query("ROLLBACK");
      }
      const results = await pending;
      assert.equal(
        waiting,
        requests.length,
        "dua transaksi harus terlihat menunggu lock",
      );
      return results.map((result) => {
        if (result.status === "rejected") throw result.reason;
        return result.value;
      });
    }),
  );
}
