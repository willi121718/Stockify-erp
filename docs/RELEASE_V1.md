# Stockify ERP v1 portfolio release

Stockify ERP v1 is a full-stack personal, noncommercial portfolio release for a fictional office-supplies distributor. It connects purchasing, sales, warehouse operations, and reporting so users can trace balances and outstanding orders back to the transactions that produced them. The app uses one organization, IDR, and the Asia/Jakarta business timezone. [Project overview and walkthrough](../README.md) · [Live deployment](https://stockify-erp-three.vercel.app) · [Private repository](https://github.com/willi121718/Stockify-erp)

The release checkpoint is `v1.0.0-portfolio`. The PM has accepted 17 of 18 work packages (94.4%). WP-G03 and project closure await final PM acceptance.

## Delivered scope

- React, Vite, TypeScript, Tailwind CSS, and shadcn/ui provide the Indonesian web interface. Express, Prisma, and Supabase PostgreSQL implement the API and data layer. Vercel serves the web build and same-origin API on HTTPS. [Architecture](ARCHITECTURE.md)
- Products, categories, units, suppliers, customers, and warehouses support opening stock, physical-count adjustments, transfers, and a movement ledger. Stock posting is atomic and links balances to source documents. [Inventory engine](INVENTORY_ENGINE.md) · [Inventory operations](INVENTORY_OPERATIONS.md)
- Purchase orders and sales orders support partial fulfillment. Goods receipts and issues retain historical prices and link to stock movements. [Purchasing](PURCHASING.md) · [Sales](SALES.md)
- Dashboard, filtered operational reports, CSV exports, and Financial Summary report confirmed orders, posted fulfillment, and outstanding commitments. [Dashboard and reports](DASHBOARD_REPORTS.md) · [Financial summary](FINANCIAL_SUMMARY.md)
- Server-side RBAC, Argon2id password hashing, revocable sessions in Secure and HttpOnly cookies, origin checks, and administrative audit protect application access. The database uses verified TLS, separate admin and runtime roles, and RLS. [Authentication](AUTHENTICATION.md) · [Security](SECURITY.md)

## Verification and operation

| Evidence | Result |
| --- | --- |
| WP-F02 release testing | Clean install, Prisma Client generation, typecheck, lint, 89 unique tests with one worker, and production build passed. The cloud integration reconciled receipts, issues, balances, and reporting. [RC1 evidence](RELEASE_RUNBOOK.md#bukti-verifikasi-rc1) |
| WP-G01 production | HTTPS, database readiness, authenticated business flows, and fixture cleanup were verified. The backup archive was verified separately from isolated restoration. [Deployment evidence](DEPLOYMENT.md) |
| WP-G02 portfolio | The production seed rerun made zero duplicate business writes. Reconciliation matched 72 balances and 99 ledger movements. The owner-authenticated browser walkthrough covered desktop, mobile, light and dark themes, inventory, purchasing, sales, and finance. The gallery contains eight screenshots. [Walkthrough evidence](PORTFOLIO.md) · [Screenshot gallery](../README.md#screenshots) |
| Accepted runtime checkpoint | `9670ee7f58a89f123a8215a2e7e21be203ee8dc0` passed CI and deployment. Compare the final tag, remote `master`, CI run, and Vercel deployment for the release checkpoint. [Accepted CI run](https://github.com/willi121718/Stockify-erp/actions/runs/48766128740) · [Accepted Vercel deployment](https://vercel.com/willi-febriansyah/stockify-erp/B8nemcWHhFicDCyEdfmu3wyR73Hh) |

Use Node.js 24 and npm 11 for local setup. Create local environment files from the workspace templates and keep production credentials in the deployment environment. For availability checks, use `/api/health` and `/api/ready`. When changing deployments, record the deployed SHA and verify compatibility with the installed schema before rollback. [Local setup](../README.md#development-and-verification) · [Database guide](DATABASE.md) · [Deployment and rollback](DEPLOYMENT.md)

The G01 production fixtures were removed. G02's temporary seed operator was disabled and its sessions revoked. G02's final browser review used direct owner sign-in with a temporary Chrome profile that was removed afterward. This evidence supports the temporary-account gate. [Production fixture cleanup](DEPLOYMENT.md) · [Portfolio operator procedure](PORTFOLIO.md#production-seed)

## Limitations and deferred work

- **G01-08 remains PARTIAL.** The backup archive and its integrity were verified. Isolated database restore remains untested. The PM accepted this limitation for portfolio use.
- **Hosting capacity.** Vercel Hobby and Supabase Free impose resource limits. Cold starts and pooler capacity can affect responsiveness. The application rate limiter counts per instance and resets at cold start. The WAF login rate limit counts per IP. [Deployment limits](DEPLOYMENT.md) · [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Supabase Free](https://supabase.com/pricing)
- **Demo access.** Public registration is disabled. Administrator credentials stay private. Use the screenshots, walkthrough, or a demonstration supervised by the owner.
- **Product scope.** One organization, IDR, and operational financial summaries are in scope. Accounting ledgers, invoicing, taxes, payment settlement, and the full master-data change timeline are deferred. Commercial production readiness remains unapproved. [Product scope](PRODUCT_SCOPE.md)
- **Cost and billing.** The release uses the recorded Vercel Hobby and Supabase Free plans. WP-G03 made no purchases. Provider invoices and current usage balances were not verified as part of the release gate.

## Work package status

| Work package | Deliverable | PM status |
| --- | --- | --- |
| WP-A01 | Project baseline | Accepted |
| WP-B01 | Full-stack scaffolding | Accepted |
| WP-B02 | Database foundation | Accepted |
| WP-B03 | Authentication and RBAC | Accepted |
| WP-B04 | Application shell | Accepted |
| WP-C01 | Master data | Accepted |
| WP-C02 | Inventory engine | Accepted |
| WP-C03 | Inventory operations | Accepted |
| WP-D01 | Purchasing | Accepted |
| WP-D02 | Sales | Accepted |
| WP-D03 | Transaction integration | Accepted |
| WP-E01 | Financial summary | Accepted |
| WP-E02 | Dashboard and reports | Accepted |
| WP-F01 | Security hardening | Accepted |
| WP-F02 | Integration and release testing | Accepted |
| WP-G01 | Cloud deployment | Accepted with G01-08 still PARTIAL |
| WP-G02 | Portfolio readiness | Accepted, G02-01 through G02-05 PASS |
| WP-G03 | Final release | Pending PM acceptance |

[Roadmap and acceptance criteria](ROADMAP.md)

## Handoff Jurnal Belajar Bagian 3

### Tahap E — Finance dan reporting

Catat bagaimana harga historis, presisi desimal, dan batas tanggal Asia/Jakarta memengaruhi hasil laporan. Ulangi contoh rekonsiliasi periode 13 November–11 Desember 2026. Cocokkan penerimaan pembelian Rp3.035.949,75 dan pengeluaran penjualan Rp1.877.898,50 di Dashboard serta Ringkasan Keuangan. Bandingkan keduanya dengan sisa komitmen yang berasal dari snapshot saat pembacaan. [Bukti finance](FINANCIAL_SUMMARY.md) · [Rekonsiliasi portofolio](PORTFOLIO.md#production-evidence)

### Tahap F — Security dan integration

Catat kontrol yang berjalan di backend dan cara membuktikannya. Gunakan uji izin per peran, cookie dan revokasi sesi, isolasi nominal, serta verifikasi audit append-only. Jelaskan mengapa checkout bersih, lockfile, dan penghitungan 89 tes unik memberi bukti yang lebih jelas untuk kandidat rilis. Simpan tautan hasil uji bersama SHA yang diperiksa. [Bukti hardening](SECURITY.md) · [Bukti RC1](RELEASE_RUNBOOK.md#bukti-verifikasi-rc1)

### Tahap G — Deployment dan release

Catat pemisahan koneksi admin dan runtime, arti health serta readiness, dan batas rate limiter per instans serta WAF per IP. Gunakan seed idempotent dan sesi browser yang dikendalikan owner untuk demo produksi. Hubungkan tag, SHA, CI, dan deployment. Tutup jurnal dengan G01-08 sebagai pekerjaan tertunda karena verifikasi integritas arsip hanya membuktikan integritas backup. [Bukti deployment](DEPLOYMENT.md) · [Walkthrough produksi](PORTFOLIO.md#authenticated-production-walkthrough)
