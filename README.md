# Stockify ERP v1

Stockify ERP is an Indonesian-language ERP for a fictional office-supplies distributor. It brings purchasing, sales, and warehouse activity into one system so staff can see how much stock is available, what remains on order, and which document changed a balance. It runs as a personal, noncommercial portfolio project with one organization, amounts in Indonesian rupiah (IDR), and the Asia/Jakarta business timezone.

The live deployment shows the sign-in page. The screenshots below show authenticated workflows. A walkthrough or a supervised demo can be arranged with the owner. Public registration is disabled and administrator credentials stay private. [Live deployment](https://stockify-erp-three.vercel.app) · [Private repository](https://github.com/willi121718/Stockify-erp)

The release checkpoint is identified by `v1.0.0-portfolio`. The Project Manager has accepted 17 of 18 work packages (94.4%). WP-G03 and project closure await final acceptance. [Release notes and work package status](docs/RELEASE_V1.md)

## What the application does

| Area | Workflow |
| --- | --- |
| Master data | Maintain products, categories, units, suppliers, customers, and warehouses |
| Inventory | Post opening balances, physical counts, and warehouse transfers. Trace each balance change to its source document |
| Purchasing | Confirm an order, receive part or all of it, and track outstanding quantities and values |
| Sales | Confirm an order, issue part or all of it, and validate available stock before posting |
| Reporting | Review stock, low-stock alerts, order and fulfillment activity, financial summaries, and CSV exports |
| Administration | Manage users, roles, sessions, audit records, and organization settings |

## Architecture and data

React, Vite, and TypeScript power the web client. Tailwind CSS and shadcn/ui provide UI primitives. The browser talks to an Express API that uses Prisma and PostgreSQL on Supabase. The app is an npm-workspace modular monolith. Vercel serves the frontend and routes same-origin `/api` requests to Express in a serverless function. The runtime uses its own least-privilege PostgreSQL role.

```mermaid
flowchart LR
  A[React web app] -->|HTTPS /api| B[Express API]
  B --> C[Authentication and role checks]
  C --> D[Purchasing, sales, inventory and reporting]
  D -->|Prisma| E[(Supabase PostgreSQL)]
```

The organization owns users, partners, and warehouse data. Each product references a category and unit. Stock balances are keyed by product and warehouse. Each movement records the quantity before and after posting, the posting sequence, and the source document. Purchase and sales lines retain their historical prices. Receipt and issue lines reference their parent order lines.

Posting a receipt increases stock, posting an issue decreases it, and transferring stock writes both warehouse movements in one transaction. A physical count uses the expected quantity and posting sequence to catch conflicts. Confirmed and posted histories are protected. Reports read committed documents and movements. Financial totals distinguish confirmed order value, posted fulfillment value, and current outstanding commitments. The dashboard shows order-date trends alongside posting-date trends. The summary represents operational commitments and fulfillment values. [Architecture](docs/ARCHITECTURE.md) · [Inventory engine](docs/INVENTORY_ENGINE.md) · [Financial summary](docs/FINANCIAL_SUMMARY.md)

The API uses server-side role checks, Argon2id password hashing, revocable sessions in Secure and HttpOnly cookies, origin checks for state changes, and an edge login rate limit in production. The database uses verified TLS, separate administration and runtime roles, and RLS on application tables. A Manager can change their own password and view administrative audit information, so supervised access and published screenshots are the public demo policy. [Authentication](docs/AUTHENTICATION.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md)

## Portfolio walkthrough

1. Sign in and open the Dashboard. Set the period to 13 November through 11 December 2026 to see the seeded order and fulfillment activity. Compare confirmed orders, posted fulfillment, outstanding commitments, and low-stock products.
2. Open **Produk** to review the fictional catalog, then open **Saldo stok** to see quantities per warehouse.
3. In **Pembelian** or **Penjualan**, compare confirmed, partially fulfilled, and completed orders. Open a fulfillment document to trace its movement.
4. Open **Ringkasan Keuangan** and use the same date range as the Dashboard to compare amounts.

The persistent `G02V1-` dataset contains 24 products, 3 warehouses, 9 purchase orders, 15 sales orders, 6 receipts, 10 issues, 4 transfers, 3 stock adjustments, and 6 opening-stock documents. Order dates span November and December 2026. Confirmations, audit events, and posting timestamps keep their actual times. Independent production reconciliation on 11 December 2026 matched 72 balances, 99 ledger movements, and both financial views.

## Screenshots

The application UI is in Indonesian. The authenticated screenshots were captured on the live deployment with the synthetic portfolio dataset.

![Stockify ERP dashboard in light mode with stock indicators and transaction totals](docs/portfolio/dashboard-light.png)

| View | Screenshot |
| --- | --- |
| Sign-in | [Stockify ERP login](docs/portfolio/login.png) |
| Dashboard | [Light mode](docs/portfolio/dashboard-light.png) · [Dark mode](docs/portfolio/dashboard-dark.png) |
| Product management | [Synthetic product catalog](docs/portfolio/products.png) |
| Inventory report | [Warehouse stock balances](docs/portfolio/inventory-report.png) |
| Purchasing | [Orders at different fulfillment stages](docs/portfolio/purchasing.png) |
| Financial reporting | [Financial Summary for the demo period](docs/portfolio/financial-summary.png) |
| Mobile | [Responsive dashboard](docs/portfolio/mobile.png) |

## Development and verification

Use Node.js 24 and npm 11. From the repository root, install dependencies and start the development workspaces.

```powershell
npm.cmd ci
if (-not (Test-Path apps/web/.env)) { Copy-Item apps/web/.env.example apps/web/.env }
if (-not (Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
npm.cmd run dev
```

The default web origin is `http://localhost:5173`. The API uses port `3001`. Set `WEB_ORIGIN` and `VITE_API_URL` consistently if those values change. The liveness endpoint is `/api/health` and the database readiness endpoint is `/api/ready`. Production uses same-origin requests with an empty `VITE_API_URL`. Configure the development database and bootstrap its first admin separately. [Database guide](docs/DATABASE.md) · [Authentication bootstrap](docs/AUTHENTICATION.md#privilege-database-dan-bootstrap)

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test -- -- --maxWorkers=1 --testTimeout=15000
npm.cmd run build
```

GitHub Actions installs dependencies from the lockfile, generates the Prisma Client, typechecks, lints, runs the automated tests with one worker, and builds both workspaces. The checks use no database credentials. The accepted RC1 evidence records 89 unique tests and cloud integration for purchasing, sales, stock, and reporting. The accepted portfolio deployment adds authenticated browser verification on desktop and mobile. [CI workflow](.github/workflows/ci.yml) · [RC1 verification](docs/RELEASE_RUNBOOK.md#bukti-verifikasi-rc1) · [Portfolio verification](docs/PORTFOLIO.md#authenticated-production-walkthrough)

Vercel builds from the private repository's `master` branch. For operations, check `/api/health` and `/api/ready`, record the deployed commit, and use the deployment guide for rollback and backup procedures. [Deployment guide](docs/DEPLOYMENT.md)

## Limitations

This is a personal, noncommercial portfolio deployment. Commercial production readiness remains unapproved. Vercel Hobby and Supabase Free have resource limits. Application rate limit counters are per instance and reset on cold starts. The WAF login rate limit is per IP.

The app supports one organization and IDR. Financial views cover operational orders and fulfillment. Accounting ledgers, invoicing, tax calculation, and payment settlement are outside the MVP. The WP-G01 backup archive was verified, and **G01-08 isolated database restore remains PARTIAL**. The Project Manager accepted this limitation for the portfolio. [Product scope](docs/PRODUCT_SCOPE.md) · [Release limitations](docs/RELEASE_V1.md#limitations-and-deferred-work)
