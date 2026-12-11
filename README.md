# Stockify ERP

Stockify ERP adalah aplikasi ERP fullstack daring untuk portofolio dan pembelajaran. Aplikasi ini memodelkan operasi distributor barang skala kecil hingga menengah dalam satu organisasi, dengan banyak pengguna, antarmuka berbahasa Indonesia, transaksi dalam Rupiah (IDR), dan penyimpanan relasional.

MVP mencakup autentikasi dan RBAC, dashboard, data master produk dan mitra, pergudangan, pembelian, penjualan, ringkasan keuangan operasional, laporan dan ekspor CSV, audit, serta pengaturan dasar.

| Bagian | Teknologi |
| --- | --- |
| Frontend (`apps/web`) | React, Vite, TypeScript, Tailwind CSS, shadcn/ui |
| Backend (`apps/api`) | Node.js, Express.js, TypeScript, Prisma |
| Database | Supabase PostgreSQL |
| Struktur dan pengelolaan | Modular Monolith, npm workspaces, Git |

## Status

Project Manager telah menerima WP-A01 sampai WP-F02 dan menutup Tahap A sampai F. Stockify ERP v1 RC1 tersedia pada Vercel Hobby dengan database Supabase portofolio terpisah. Bukti verifikasi WP-G01 dan batas penggunaan dicatat di panduan deployment. [Stockify ERP](https://stockify-erp-three.vercel.app)

## Pengembangan lokal

Gunakan Node.js 24 dan npm 11. Jalankan perintah dari root repositori di PowerShell. `npm.cmd` menjalankan npm tanpa bergantung pada izin eksekusi skrip PowerShell.

```powershell
npm.cmd ci
if (-not (Test-Path apps/web/.env)) { Copy-Item apps/web/.env.example apps/web/.env }
if (-not (Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
npm.cmd run dev
```

Salin template jika file `.env` workspace belum tersedia. Kedua layanan juga memiliki nilai default untuk pengembangan lokal.

| Konfigurasi | Default | Kegunaan |
| --- | --- | --- |
| `apps/web/.env` · `VITE_API_URL` | `http://localhost:3001` | Base URL publik API yang digunakan browser |
| `apps/api/.env` · `PORT` | `3001` | Port Express |
| `apps/api/.env` · `WEB_ORIGIN` | `http://localhost:5173` | Satu origin browser yang diizinkan oleh CORS |

Buka frontend di `http://localhost:5173`. Jika port API berubah, sesuaikan `PORT` dan `VITE_API_URL`. Untuk mengganti port Vite, jalankan `npm.cmd run dev -w @stockify/web -- --port 5174` dan `npm.cmd run dev -w @stockify/api` di terminal terpisah, lalu sesuaikan `WEB_ORIGIN` menjadi `http://localhost:5174` sebelum menyalakan API.

`GET http://localhost:3001/api/health` mengembalikan HTTP 200 dengan `{"status":"ok","service":"stockify-api"}` saat proses API berjalan. Halaman awal memeriksa endpoint ini langsung dari browser. Frontend dan liveness tetap berjalan tanpa database. `GET http://localhost:3001/api/ready` mengembalikan HTTP 200 saat organisasi dan tabel audit dapat diakses. Endpoint mengembalikan HTTP 503 saat akses database belum siap.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

Build menghasilkan `apps/web/dist` dan `apps/api/dist`. Setelah build, jalankan API terkompilasi dengan `npm.cmd run start -w @stockify/api`. Frontend menggunakan `VITE_API_URL` yang tersedia saat build. Production memakai route same-origin `/api` jika variabel kosong. Lihat runbook untuk environment production dan prosedur pemulihan.

## Database development

Prisma Client digenerate saat instalasi. Jika diperlukan, jalankan `npm.cmd run db:generate -w @stockify/api`. Lihat panduan database untuk konfigurasi Supabase, migrasi, seed, dan pemeriksaan akses. Sebelum login pertama, buat admin melalui bootstrap lokal yang dijelaskan di panduan autentikasi.

## Dokumentasi

- [Ruang lingkup produk dan matriks akses](docs/PRODUCT_SCOPE.md)
- [Master data, izin, dan kontrak API](docs/MASTER_DATA.md)
- [Gudang, inventory engine, dan rekonsiliasi](docs/INVENTORY_ENGINE.md)
- [Stok awal, penyesuaian, transfer, dan riwayat stok](docs/INVENTORY_OPERATIONS.md)
- [Pesanan pembelian dan penerimaan barang](docs/PURCHASING.md)
- [Pesanan penjualan dan pengeluaran barang](docs/SALES.md)
- [Integrasi transaksi dan sumber data pelaporan](docs/TRANSACTION_INTEGRATION.md)
- [Ringkasan keuangan operasional](docs/FINANCIAL_SUMMARY.md)
- [Dashboard, laporan operasional, dan ekspor CSV](docs/DASHBOARD_REPORTS.md)
- [Keamanan kandidat deployment portofolio](docs/SECURITY.md)
- [Runbook rilis dan rollback RC1](docs/RELEASE_RUNBOOK.md)
- [Deployment Vercel dan alternatif Render](docs/DEPLOYMENT.md)
- [Application shell dan navigasi](docs/APPLICATION_SHELL.md)
- [Autentikasi, bootstrap admin, dan RBAC](docs/AUTHENTICATION.md)
- [Database development dan batas akses](docs/DATABASE.md)
- [Arsitektur dan model data konseptual](docs/ARCHITECTURE.md)
- [Aturan bisnis dan alur transaksi](docs/BUSINESS_RULES.md)
- [Roadmap dan kriteria penerimaan](docs/ROADMAP.md)
- [Standar pengembangan](docs/DEVELOPMENT_STANDARDS.md)
- [Instruksi coding agent](AGENTS.md)
