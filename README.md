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

WP-A01 menyiapkan dokumentasi baseline dan menunggu penerimaan Project Manager. Implementasi aplikasi dimulai pada WP-B01. Kesiapan untuk penggunaan komersial memerlukan verifikasi lanjutan.

## Dokumentasi

- [Ruang lingkup produk dan matriks akses](docs/PRODUCT_SCOPE.md)
- [Arsitektur dan model data konseptual](docs/ARCHITECTURE.md)
- [Aturan bisnis dan alur transaksi](docs/BUSINESS_RULES.md)
- [Roadmap dan kriteria penerimaan](docs/ROADMAP.md)
- [Standar pengembangan](docs/DEVELOPMENT_STANDARDS.md)
- [Instruksi coding agent](AGENTS.md)
