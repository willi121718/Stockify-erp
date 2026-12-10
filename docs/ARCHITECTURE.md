# Arsitektur baseline

Stockify ERP memakai Modular Monolith. Satu aplikasi Express menyatukan modul bisnis, dan React memakai REST API. npm workspaces mengelola `apps/web` dan `apps/api`. Stack lengkap tercantum di [README](../README.md).

`React frontend → REST API → Express routes dan middleware → Controllers → Services → Prisma → Supabase PostgreSQL`

| Lapisan | Tanggung jawab |
| --- | --- |
| React | Antarmuka, navigasi, formulir, state klien, dan konsumsi API. |
| Routes | Memetakan endpoint HTTP dan memasang middleware yang relevan. |
| Middleware | Autentikasi, otorisasi endpoint, integrasi validasi input, dan kebutuhan tingkat request. |
| Controllers | Menerjemahkan request tervalidasi ke panggilan service dan hasilnya ke respons HTTP. |
| Services | Menjalankan aturan bisnis, memeriksa izin sesuai konteks operasi, dan mengorkestrasi transaksi lintas modul. |
| Prisma | Mengakses database dari backend, termasuk operasi di dalam transaksi. |
| PostgreSQL | Menyimpan data relasional, menegakkan constraint, dan menjamin integritas transaksi. |

Semua akses database bisnis berasal dari Express. Browser hanya menerima konfigurasi publik dan mengirim operasi bisnis lewat API. Kredensial database tetap di backend. Pertahankan jalur langsung service ke Prisma. Gunakan modul berbasis fitur dan panggilan service dalam proses yang sama. Arsitektur ini mengecualikan generic repository, framework dependency injection, microservices, event bus, distributed messaging, dan infrastruktur spekulatif.

## Tata letak usulan

```text
apps/
  web/src/
    app/                     # shell, routing, konfigurasi aplikasi
    features/                # UI per fitur
  api/
    prisma/                  # lokasi usulan skema dan migrasi pada WP-B02
    src/
      app/                   # perakitan Express dan konfigurasi
      middleware/            # kebutuhan lintas fitur pada level request
      modules/
        auth/
        catalog/             # produk, kategori, unit
        partners/            # supplier, pelanggan
        inventory/           # gudang, saldo, pergerakan, transfer, penyesuaian
        purchasing/
        sales/
        reporting/           # dashboard, ringkasan, laporan, CSV
        administration/      # pengguna, peran, pengaturan, audit
```

Routes, controllers, dan services tinggal di modulnya. Purchasing dan Sales memiliki dokumen pesanan serta pemenuhan. Inventory memiliki semua mutasi saldo dan pergerakan. Ketika receipt atau issue diposting, service dokumen mengoordinasikan keduanya dalam satu transaksi database. Reporting membaca sumber operasional. Administration mengelola akun, peran, pengaturan, dan pembacaan audit. Service yang melakukan aksi mencatat audit yang relevan, termasuk di transaksi posting yang sama.

## Model data konseptual

Relasi berikut memandu desain WP-B02. Nama entitas adalah konsep domain. Skema Prisma, tipe kolom lengkap, dan migrasi ditentukan pada work package implementasi.

| Entitas | Relasi dan tanggung jawab |
| --- | --- |
| `Role`, `User` | Satu Role tetap dapat dimiliki banyak User. Baseline mengasumsikan satu Role per User. User dapat menjadi pembuat, pemosting, atau aktor audit atas banyak rekaman. |
| `Category`, `Unit`, `Product` | Satu Category dan satu Unit per Product. Masing-masing dapat dirujuk oleh banyak Product. Product dirujuk oleh detail transaksi dan saldo stok. |
| `Supplier`, `Customer` | Satu Supplier dapat memiliki banyak PurchaseOrder. Satu Customer dapat memiliki banyak SalesOrder. |
| `Warehouse`, `InventoryBalance` | Satu baris saldo untuk setiap pasangan Product dan Warehouse, dengan constraint unik komposit. Masing-masing Product dan Warehouse dapat muncul di banyak saldo. |
| `StockMovement` | Banyak pergerakan dapat terjadi untuk satu pasangan Product dan Warehouse. Setiap pergerakan menyimpan delta kuantitas bertanda, aktor, waktu posting, serta satu referensi detail sumber yang sah. |
| `StockTransfer`, `StockTransferItem` | Header memiliki satu gudang asal dan satu gudang tujuan yang berbeda. Satu header memiliki banyak detail produk dan kuantitas. Setiap detail terposting menghasilkan satu pergerakan keluar dan satu masuk. |
| `StockAdjustment`, `StockAdjustmentItem` | Header memiliki satu gudang, alasan, dan tipe stok awal atau penyesuaian. Detail menyimpan hitungan fisik, kuantitas tercatat, dan urutan posting saat hitungan. Setiap detail dengan selisih menghasilkan satu pergerakan. |
| `PurchaseOrder`, `PurchaseOrderItem` | Header merujuk satu Supplier dan satu Warehouse. Baris menyimpan produk, kuantitas, satuan dan harga historis, serta subtotal. |
| `GoodsReceipt`, `GoodsReceiptItem` | Header mengambil Warehouse dari PurchaseOrder. Baris merujuk PurchaseOrderItem dari pesanan yang sama dan merekam kuantitas diterima. Harga historis dibaca dari pesanan. Setiap baris terposting menghasilkan satu pergerakan masuk. |
| `SalesOrder`, `SalesOrderItem` | Header merujuk satu Customer dan memuat banyak detail Product, kuantitas pesanan, dan harga satuan historis. |
| `GoodsIssue`, `GoodsIssueItem` | Header merujuk satu SalesOrder yang menentukan gudang asal. Detail mengikat kuantitas pengeluaran ke satu baris pesanan yang menyediakan harga dan satuan historis. Setiap detail terposting menghasilkan satu pergerakan keluar. |
| `AuditLog` | Banyak kejadian per User. Setiap kejadian menyimpan aktor, tindakan, identitas target, dan waktu kejadian. |
| `Setting` | Satu nilai konfigurasi global per kunci unik. Perubahan mencatat aktor dan waktu. |

PO dan GR memuat 1 sampai 12 baris sejak draf. Satu PO dapat memiliki beberapa penerimaan terposting. [Kontrak pemenuhan pembelian](PURCHASING.md)

SO dan GI memuat 1 sampai 12 baris. Setiap GI terposting memperbarui sisa SO per produk dan mengurangi saldo melalui Inventory Engine pada transaksi yang sama. [Kontrak pemenuhan penjualan](SALES.md)

Kardinalitas dokumen pemenuhan penjualan mengikuti keputusan WP-D02. Konfirmasi atau posting membutuhkan detail valid. Simpan atribusi dan waktu pembuatan, perubahan draf, konfirmasi, pembatalan, atau posting sesuai operasi. Gunakan foreign key untuk referensi domain dan penghapusan terbatas pada data yang sudah menjadi bagian dari histori.

Pergerakan stok harus dapat ditelusuri ke tepat satu detail receipt, issue, transfer, atau adjustment. Terapkan referensi yang dapat divalidasi database dan keunikan identitas sumber per arah untuk mencegah pergerakan duplikat. Status posting per header, penguncian transaksi, serta batas pemenuhan per baris melindungi dari posting ulang dan duplikasi lintas dokumen. Rinciannya ada di [aturan bisnis](BUSINESS_RULES.md).

Pesanan mengikuti `DRAFT → CONFIRMED → FULFILLED` atau `CANCELLED` jika belum ada pemenuhan terposting. Dokumen mutasi stok mengikuti `DRAFT → POSTED` atau `DRAFT → CANCELLED`. Tahap antara konfirmasi dan pemenuhan penuh bergantung pada keputusan partial fulfillment. Histori posting tetap dapat ditelusuri selama koreksi.

## Keputusan terbuka

| Pemilik | Keputusan yang harus diselesaikan |
| --- | --- |
| Project Manager | Terima atau sesuaikan scope, matriks akses, dan asumsi satu peran per pengguna. |
| WP-B02 dan WP-C02 | Finalisasi constraint dan representasi referensi sumber, presisi kuantitas dan uang, serta mekanisme SQL/Prisma untuk kendali konkurensi. |
| WP-B03 | Login email dan password Argon2id, sesi PostgreSQL delapan jam, cookie HttpOnly, dan administrasi akun melalui backend. Lihat [autentikasi dan RBAC](AUTHENTICATION.md). |
| WP-D01 dan WP-D02 | Putuskan partial fulfillment per alur, kardinalitas final, serta perlakuan koreksi receipt dan issue. Konfirmasi kebijakan pembulatan sebelum implementasi transaksi. |
| WP-E01 | Tetapkan definisi metrik keuangan operasional, periode laporan, dan perlakuan koreksi yang disetujui. |
