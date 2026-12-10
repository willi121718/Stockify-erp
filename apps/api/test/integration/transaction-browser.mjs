import assert from "node:assert/strict";
import console from "node:console";
import process from "node:process";
import { spawn, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { Buffer } from "node:buffer";
import { URL, fileURLToPath } from "node:url";

export async function runBrowser({
  root,
  web,
  webPort,
  api,
  users,
  prefix,
  p,
  order,
  grDraft,
  move,
  sales,
  main,
  branch,
  correction,
}) {
  const tmp = fileURLToPath(new URL("tmp/", root));
  await mkdir(tmp, { recursive: true });
  const profile = await mkdtemp(resolve(tmp, "stockify-d03-chrome-"));
  const processes = [];
  let socket;
  let phase = "startup";
  function launch(executable, args, options = {}) {
    const child = spawn(executable, args, {
      windowsHide: true,
      stdio: "ignore",
      ...options,
    });
    child.on("error", () => {});
    processes.push(child);
    return child;
  }
  function get(url) {
    return globalThis.fetch(url, {
      signal: globalThis.AbortSignal.timeout(1200),
    });
  }
  async function until(predicate, ms = 45_000) {
    const end = Date.now() + ms;
    do {
      const value = await predicate().catch(() => null);
      if (value) return value;
      await pause(100);
    } while (Date.now() < end);
    throw new Error("timeout");
  }

  try {
    launch(
      process.execPath,
      [
        fileURLToPath(new URL("node_modules/vite/bin/vite.js", root)),
        "--port",
        String(webPort),
        "--strictPort",
      ],
      {
        cwd: new URL("apps/web/", root),
        env: { ...process.env, VITE_API_URL: api },
      },
    );
    await until(async () => (await get(web)).ok);

    launch("C:/Program Files/Google/Chrome/Application/chrome.exe", [
      "--headless=new",
      "--disable-gpu",
      "--disable-background-networking",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ]);
    const debugPort = await until(
      async () =>
        (await readFile(resolve(profile, "DevToolsActivePort"), "utf8")).split(
          /\r?\n/,
        )[0],
    );
    const cdp = `http://127.0.0.1:${debugPort}`;
    const { Browser: browser } = await (
      await get(`${cdp}/json/version`)
    ).json();
    const tabs = await (await get(`${cdp}/json/list`)).json();
    socket = new globalThis.WebSocket(
      tabs.find((tab) => tab.type === "page").webSocketDebuggerUrl,
    );
    await new Promise((resolveOpen, reject) => {
      socket.addEventListener("open", resolveOpen, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });

    let id = 0;
    const pending = new Map();
    socket.addEventListener("message", ({ data }) => {
      const message = JSON.parse(data);
      const callback = pending.get(message.id);
      if (!callback) return;
      pending.delete(message.id);
      callback(message);
    });

    function send(method, params = {}) {
      const serial = ++id;
      return new Promise((done, reject) => {
        const timer = globalThis.setTimeout(() => {
          pending.delete(serial);
          reject(new Error(method));
        }, 15000);
        pending.set(serial, (message) => {
          globalThis.clearTimeout(timer);
          if (message.error) reject(new Error(method));
          else done(message.result);
        });
        socket.send(JSON.stringify({ id: serial, method, params }));
      });
    }

    async function evaluate(expression) {
      const result = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
      });
      if (result.exceptionDetails) throw new Error("page expression");
      return result.result.value;
    }
    const heading = (expected) =>
      until(
        async () =>
          await evaluate(
            `Array.from(document.querySelectorAll("h1,h2,h3")).some(element => element.textContent.trim() === ${JSON.stringify(expected)})`,
          ),
      );
    const text = (expected) =>
      until(
        async () =>
          await evaluate(
            `document.body.textContent.includes(${JSON.stringify(expected)})`,
          ),
      );
    const at = (path) =>
      until(
        async () =>
          await evaluate(`location.pathname === ${JSON.stringify(path)}`),
      );
    async function submit(formSelector, fields) {
      assert.equal(
        await evaluate(`(() => {
        const form = document.querySelector(${JSON.stringify(formSelector)});
        if (!form) return false;
        for (const [name, value] of Object.entries(${JSON.stringify(fields)})) {
          const input = form.elements.namedItem(name);
          if (!input) return false;
          input.value = value;
        }
        form.requestSubmit();
        return true;
      })()`),
        true,
      );
    }
    async function click(selector) {
      assert.equal(
        await evaluate(
          `(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) return false; element.focus(); element.click(); return true; })()`,
        ),
        true,
      );
    }
    async function clickText(label) {
      assert.equal(
        await evaluate(
          `(() => { const element = [...document.querySelectorAll("button")].find(x => x.textContent.trim() === ${JSON.stringify(label)}); if (!element) return false; element.focus(); element.click(); return true; })()`,
        ),
        true,
      );
    }

    const file = (name) => new URL("tmp/wp-d03-" + name + ".png", root);
    async function capture(name) {
      const screenshot = await send("Page.captureScreenshot", {
        format: "png",
        fromSurface: true,
      });
      await writeFile(file(name), Buffer.from(screenshot.data, "base64"));
    }
    async function changeValue(selector, value) {
      assert.equal(
        await evaluate(`(() => {
        const control = document.querySelector(${JSON.stringify(selector)});
        if (!control) return false;
        if (control instanceof HTMLInputElement) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(control, ${JSON.stringify(value)});
          control.dispatchEvent(new Event("input", {bubbles:true}));
        } else {
          control.value = ${JSON.stringify(value)};
          control.dispatchEvent(new Event("change", {bubbles:true}));
        }
        return true;
      })()`),
        true,
      );
    }

    async function login(role) {
      await heading("Masuk");
      await submit("form", {
        email: users[role].email,
        password: users[role].password,
      });
      await heading("Dashboard");
    }
    async function logout() {
      await click('summary[aria-label="Menu akun"]');
      await clickText("Keluar");
      await heading("Masuk");
    }
    async function visitLink(path) {
      const selector = "main a[href='" + path + "']";
      await shown(selector);
      await click(selector);
      await at(path);
    }
    async function navigate(path, title) {
      await send("Page.navigate", { url: web + path });
      await at(path.split("?")[0]);
      await heading(title);
    }

    async function shown(selector) {
      return until(
        async () =>
          await evaluate(
            "!!document.querySelector(" + JSON.stringify(selector) + ")",
          ),
      );
    }

    async function followHistory(label, href) {
      await shown('main a[href^="/riwayat-stok?"]');
      await click('main a[href^="/riwayat-stok?"]');
      await heading("Riwayat Stok");
      await text(label);
      await shown("main a[href='" + href + "']");
    }

    const orderRoute = "/pembelian/pesanan/" + order.id;
    const receiptRoute = "/pembelian/penerimaan/" + grDraft.id;
    const saleRoute = "/penjualan/pesanan/" + sales.id;
    const issueFormRoute = "/penjualan/pengeluaran/baru?orderId=" + sales.id;
    const transferRoute = "/transfer-gudang/" + move.id;

    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1360,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    phase = "login Admin dan pratinjau awal";
    await send("Page.navigate", { url: web + "/login" });
    await login("ADMIN");
    await navigate(issueFormRoute, "Buat draf pengeluaran");
    await changeValue('select[name="issue-product-0"]', p.id);
    await text("Stok tersedia 0,000");

    phase = "posting GR, refresh PO, referensi ledger";
    await navigate(receiptRoute, "Detail dokumen");
    await clickText("Posting penerimaan");
    await clickText("Lanjutkan posting penerimaan");
    await text("Penerimaan berhasil diposting.");
    await text("Terposting");
    await text("Pergerakan #");
    await visitLink(orderRoute);
    await text("Diterima lengkap");
    assert.equal(
      await evaluate(
        "!document.querySelector('main').textContent.includes('Penerimaan berhasil diposting.')",
      ),
      true,
    );
    await capture("purchasing-posted");
    await visitLink(receiptRoute);
    await followHistory("Penerimaan pembelian", receiptRoute);

    phase = "transfer dan dua movement terkait";
    await navigate(transferRoute, "Detail dokumen");
    await clickText("Posting dokumen");
    await clickText("Konfirmasi posting");
    await text("Dokumen berhasil diposting.");
    await text("Terposting");
    await followHistory("Transfer masuk", transferRoute);
    await text("Transfer keluar");
    await capture("transfer-history");

    phase = "refresh form GI setelah transfer";
    await navigate(issueFormRoute, "Buat draf pengeluaran");
    await changeValue('select[name="issue-product-0"]', p.id);
    await text("Stok tersedia 3,000");
    await text("Sisa SO 3,000");
    await capture("sales-available");
    phase = "posting GI di Chrome";
    await changeValue('input[name="issue-quantity-0"]', "3.000");
    await submit('main form:has(input[name="issue-quantity-0"])', {
      deliveryRef: prefix + "Chrome",
    });
    await heading("Detail dokumen");
    await clickText("Posting pengeluaran");
    await clickText("Lanjutkan posting pengeluaran");
    await text("Pengeluaran berhasil diposting.");
    await text("Terposting");
    const issueRoute = await evaluate("location.pathname");
    phase = "tautan balik movement GI dan SO";
    await followHistory("Pengeluaran penjualan", issueRoute);
    await visitLink(issueRoute);
    await visitLink(saleRoute);
    await text("Terpenuhi lengkap");
    await text("0,000");
    assert.equal(
      await evaluate(
        "!document.querySelector('main').textContent.includes('Pengeluaran berhasil diposting.')",
      ),
      true,
    );

    phase = "saldo aktual lintas gudang dan koreksi";
    await navigate("/inventaris", "Inventaris");
    await changeValue('input[placeholder="SKU atau nama produk"]', p.sku);
    await clickText("Cari");
    function balanceRow(name, quantity) {
      return (
        "[...document.querySelectorAll('main table tbody tr')].some(r=>r.textContent.includes(" +
        JSON.stringify(p.sku) +
        ")&&r.textContent.includes(" +
        JSON.stringify(name) +
        ")&&r.textContent.includes(" +
        JSON.stringify(quantity) +
        "))"
      );
    }
    await until(async () => await evaluate(balanceRow(main.name, "7,000")));
    await until(async () => await evaluate(balanceRow(branch.name, "0,000")));
    await capture("inventory-final");
    if (correction) {
      const correctionRoute = "/penyesuaian-stok/" + correction.id;
      await navigate(correctionRoute, "Detail dokumen");
      await followHistory("Penyesuaian keluar", correctionRoute);
      await text("-2,000");
    }

    phase = "mobile 390 px dan route terlarang";
    await navigate(saleRoute, "Detail dokumen");
    await text("Terpenuhi lengkap");
    await changeValue("#theme-select", "dark");
    await until(
      async () =>
        (await evaluate("document.documentElement.dataset.theme")) === "dark",
    );
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await until(
      async () =>
        await evaluate(
          "innerWidth===390 && document.documentElement.scrollWidth<=innerWidth",
        ),
    );
    await capture("mobile-fulfilled");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1360,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await logout();
    await login("SALES");
    await navigate(orderRoute, "Akses ditolak");
    await logout();
    await send("Browser.close").catch(() => {});
    console.log(
      "PASS " +
        browser +
        ", GR/transfer/GI diposting, pratinjau SO 0.000→3.000, saldo 7.000/0.000, referensi dua arah, route Sales→PO ditolak, viewport 390 px tema gelap.",
    );
  } catch (error) {
    const line = String(error?.stack ?? "").match(
      /transaction-browser\.mjs:(\d+)/,
    )?.[1];
    console.error(
      `FAIL browser ${phase}${line ? " (baris " + line + ")" : ""}. Detail form dan koneksi disembunyikan.`,
    );
    throw new Error("browser smoke failed", { cause: error });
  } finally {
    socket?.close();
    for (const child of processes.reverse()) {
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
          windowsHide: true,
        });
      }
    }
    await until(async () => (await get(web).catch(() => null)) === null);
    if (
      resolve(profile).startsWith(resolve(tmp) + sep + "stockify-d03-chrome-")
    ) {
      await rm(profile, {
        recursive: true,
        force: true,
        maxRetries: 9,
        retryDelay: 250,
      });
      console.log(
        "PASS Vite dan browser uji dihentikan, profil sementara dibersihkan.",
      );
    }
  }
}
