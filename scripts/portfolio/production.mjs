import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import console from "node:console";
import { randomBytes } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { request } from "node:https";
import { Resolver } from "node:dns/promises";
import { isIPv4 } from "node:net";
import process from "node:process";
import { URL, URLSearchParams } from "node:url";
import { parseEnv } from "node:util";
import pg from "pg";
import { readDatabaseUrl } from "../../apps/api/dist/db/env.js";
import { hashPassword } from "../../apps/api/dist/modules/auth/security.js";

export const origin = "https://stockify-erp-three.vercel.app";
const host = new URL(origin).hostname;
const ref = "drfqibbcwqejimndvlcf";
const local = (file) =>
  new URL(`../../.cache/supabase/${file}`, import.meta.url);
const account = {
  id: "02669b2b-de7b-4ad5-8e2c-f6b955c583ac",
  email: "portfolio-g02v1-operator@example.test",
  name: "Operator Demo Stockify",
};

async function apiAddress() {
  const resolver = new Resolver({ timeout: 4000, tries: 1 });
  const [direct] = await resolver.resolve4(host).catch(() => []);
  if (direct) return direct;
  // Resolve only the public app hostname. HTTPS still verifies the original hostname.
  const answer = await globalThis.fetch(
    "https://1.1.1.1/dns-query?" +
      new URLSearchParams({ name: host, type: "A" }),
    {
      headers: { Accept: "application/dns-json" },
      redirect: "error",
      signal: globalThis.AbortSignal.timeout(6500),
    },
  );
  if (!answer.ok) throw Error("Public DNS resolution failed");
  const data = await answer.json();
  const address = data.Answer?.find(
    (item) => item.type === 1 && isIPv4(item.data),
  )?.data;
  if (!address) throw Error("Public DNS returned no IPv4 address");
  return address;
}

async function apiClient() {
  const address = await apiAddress();
  let cookie;
  async function call(path, body, expected = body === undefined ? 200 : 201) {
    const method = body === undefined ? "GET" : "POST";
    const result = await new Promise((resolve, reject) => {
      const req = request(
        origin + "/api" + path,
        {
          method,
          family: 4,
          rejectUnauthorized: true,
          timeout: 25_000,
          lookup(name, options, done) {
            if (name !== host) return done(Error("Unexpected app host"));
            if (options.all) return done(null, [{ address, family: 4 }]);
            done(null, address, 4);
          },
          headers: {
            Origin: origin,
            ...(cookie ? { Cookie: cookie } : {}),
            ...(body === undefined
              ? {}
              : { "Content-Type": "application/json" }),
          },
        },
        (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("error", reject);
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString("utf8"),
            }),
          );
        },
      );
      req.on("error", reject);
      req.on("timeout", () => req.destroy(Error("API request timed out")));
      req.end(body === undefined ? undefined : JSON.stringify(body));
    });
    if (result.status !== expected) {
      const error = Error("Unexpected HTTP status");
      error.code = `HTTP_${method}_${path.split(/[/?]/).slice(1, 3).join("_")}_${result.status}`;
      throw error;
    }
    if (path === "/auth/login")
      cookie = result.headers["set-cookie"]?.[0]?.split(";")[0];
    return result.body ? JSON.parse(result.body) : undefined;
  }
  return { call, address };
}

async function connect() {
  assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED, "0");
  const env = parseEnv(readFileSync(local("stockify-erp-prod.env"), "utf8"));
  assert.equal(env.SUPABASE_PROJECT_REF, ref);
  const uri = readDatabaseUrl("migration", env);
  const url = new URL(uri);
  assert.equal(url.hostname, "aws-1-ap-northeast-2.pooler.supabase.com");
  assert.equal(url.username, `postgres.${ref}`);
  assert.equal(
    realpathSync(url.searchParams.get("sslrootcert")),
    realpathSync(local("stockify-erp-prod-ca.pem")),
  );
  const db = new pg.Client({
    connectionString: uri,
    connectionTimeoutMillis: 12_000,
    query_timeout: 20_000,
  });
  db.on("error", () => {});
  try {
    await db.connect();
    const {
      rows: [state],
    } = await db.query(`
      SELECT current_user='postgres' AND session_user='postgres'
        AND current_database()='postgres' AS admin,
        (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS ssl,
        EXISTS (SELECT FROM stockify.organization
          WHERE id=1 AND currency='IDR' AND timezone='Asia/Jakarta') AS organization
    `);
    assert(
      db.connection.stream.authorized &&
        state.admin &&
        state.ssl &&
        state.organization,
    );
    return db;
  } catch (error) {
    await db.end().catch(() => {});
    throw error;
  }
}

async function accountTransaction(db, operation) {
  await db.query("BEGIN");
  try {
    await db.query("SET LOCAL log_parameter_max_length=0");
    await db.query("SET LOCAL log_parameter_max_length_on_error=0");
    await operation();
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

async function lock(db) {
  const {
    rows: [{ acquired }],
  } = await db.query("SELECT pg_try_advisory_lock(72302, 1) AS acquired");
  assert(acquired, "Another portfolio run is active");
}

export async function withProduction(
  flag,
  operation,
  { browser = false, localPreview = false } = {},
) {
  assert.equal(
    flag,
    "--production-stockify-erp-prod",
    "Explicit production flag required",
  );
  assert(!localPreview || browser);
  const live = localPreview ? undefined : await apiClient();
  if (live) assert.equal((await live.call("/ready")).status, "ready");
  let db = await connect();
  let armed = false;
  const password = randomBytes(32).toString("base64url");
  const credentials = { email: account.email, password };
  try {
    await lock(db);
    await accountTransaction(db, async () => {
      const { rows } = await db.query(
        `
        SELECT id, email, organization_id, role FROM stockify."user"
        WHERE id=$1 OR email=$2 FOR UPDATE
      `,
        [account.id, account.email],
      );
      if (rows.length)
        assert.deepEqual(rows, [
          {
            id: account.id,
            email: account.email,
            organization_id: 1,
            role: "ADMIN",
          },
        ]);
      const hash = await hashPassword(password);
      armed = true;
      if (!rows.length) {
        await db.query(
          `
          INSERT INTO stockify."user"(id, email, name, password_hash, role)
          VALUES ($1,$2,$3,$4,'ADMIN')
        `,
          [account.id, account.email, account.name, hash],
        );
      } else {
        await db.query(
          `
          UPDATE stockify."user" SET is_active=true, password_hash=$3, updated_at=now()
          WHERE id=$1 AND email=$2
        `,
          [account.id, account.email, hash],
        );
        await db.query(
          "UPDATE stockify.session SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",
          [account.id],
        );
      }
    });
    if (!browser) {
      const { user } = await live.call("/auth/login", credentials, 200);
      assert.equal(user.id, account.id);
    }
    return await operation({
      ...live,
      db,
      actorId: account.id,
      credentials,
    });
  } finally {
    try {
      if (armed) {
        const disable = () =>
          accountTransaction(db, async () => {
            await db.query(
              `
            UPDATE stockify."user" SET is_active=false, updated_at=now()
            WHERE id=$1 AND email=$2 AND organization_id=1 AND role='ADMIN'
          `,
              [account.id, account.email],
            );
            await db.query(
              `
            UPDATE stockify.session SET revoked_at=now()
            WHERE revoked_at IS NULL AND user_id IN (
              SELECT id FROM stockify."user" WHERE id=$1 AND email=$2
              AND organization_id=1 AND role='ADMIN'
            )
          `,
              [account.id, account.email],
            );
          });
        try {
          await disable();
        } catch {
          await db.end().catch(() => {});
          db = await connect();
          await lock(db);
          await disable();
        }
        console.log("Portfolio operator disabled and sessions revoked.");
      }
    } finally {
      await db.end().catch(() => {});
    }
  }
}
