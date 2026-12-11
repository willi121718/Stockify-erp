# Roadmap Stockify ERP

Roadmap berisi **18 work package** di tujuh tahap. Project Manager telah menerima 17 work package (94,4%) sampai WP-G02. WP-G01 diterima dengan keterbatasan G01-08 yang tetap PARTIAL karena isolated database restore belum diuji. WP-G03 dan penutupan proyek menunggu penerimaan akhir PM. [Status seluruh work package](RELEASE_V1.md#work-package-status)

## Stage A — Product Planning & Architecture

**Kriteria penerimaan tahap** — Delapan file baseline tersedia, tautan internal valid, seluruh 18 WP memiliki kriteria selesai, dan hasil pemeriksaan serta status checkpoint lokal tercatat.

### WP-A01: Project baseline

- **Tujuan** — Menyepakati ruang lingkup dan batas implementasi.
- **Deliverable** — README, AGENTS, lima dokumen baseline, `.gitignore`, dan laporan checkpoint.
- **Dependensi** — Mandiri.
- **Definition of Done** — Seluruh delapan file saling konsisten, keputusan terbuka tercatat, dan checkpoint lokal dibuat bila prasyarat Git tersedia.
- **Verifikasi** — Periksa file, tautan, cakupan roadmap, diff, whitespace, dan potensi rahasia.

## Stage B — Foundation

**Kriteria penerimaan tahap** — Build frontend dan backend berhasil. PostgreSQL dapat diakses dari API melalui migrasi yang dapat diulang. Login, penolakan akses, dan navigasi shell terbukti melalui pengujian integrasi.

### WP-B01: Fullstack scaffolding

- **Tujuan** — Menyiapkan fondasi monorepo yang dapat dijalankan.
- **Deliverable** — npm workspaces, kerangka React/Vite dan Express, serta skrip dasar.
- **Dependensi** — WP-A01 diterima.
- **Definition of Done** — Kedua workspace dapat dijalankan dan dikompilasi dari root sesuai skrip repo.
- **Verifikasi** — Jalankan instalasi bersih, typecheck, build, dan smoke test API lokal.

### WP-B02: Database foundation

- **Tujuan** — Menyediakan jalur backend ke PostgreSQL dan fondasi migrasi.
- **Deliverable** — Konfigurasi Prisma, koneksi Supabase PostgreSQL, migrasi awal, dan konvensi constraint serta presisi.
- **Dependensi** — WP-B01.
- **Definition of Done** — Migrasi awal berhasil pada database pengujian kosong dan hanya backend dapat menggunakan kredensial database.
- **Verifikasi** — Terapkan migrasi di lingkungan uji, jalankan query via API, dan periksa bundle frontend serta konfigurasi rahasia.

### WP-B03: Authentication & RBAC

- **Tujuan** — Menegakkan identitas dan otorisasi backend.
- **Deliverable** — Keputusan autentikasi, login/logout, pengelolaan akun dan peran, serta middleware dan pemeriksaan izin.
- **Dependensi** — WP-B02, matriks akses diterima.
- **Definition of Done** — Pengguna terautentikasi dapat melakukan operasi sesuai perannya. Akun nonaktif, sesi yang tidak valid, dan izin yang tidak diberikan ditolak.
- **Verifikasi** — Uji autentikasi, penolakan per peran, serta administrasi akun dengan API.

### WP-B04: Application shell

- **Tujuan** — Menyediakan antarmuka dasar berbahasa Indonesia.
- **Deliverable** — Layout, navigasi, routing, antarmuka autentikasi, dan komponen UI dasar.
- **Dependensi** — WP-B01, WP-B03.
- **Definition of Done** — Pengguna dapat masuk, menavigasi rute sesuai izin, dan melihat status error yang relevan.
- **Verifikasi** — Uji build dan alur browser untuk akses publik, login, navigasi, dan rute terlarang.

## Stage C — Core Inventory

**Kriteria penerimaan tahap** — Data master dapat dikelola sesuai peran. Saldo berhasil direkonsiliasi terhadap pergerakan. Uji konkurensi, duplikasi, dan rollback lulus untuk operasi stok yang tersedia.

### WP-C01: Master data

- **Tujuan** — Menyediakan referensi untuk transaksi.
- **Deliverable** — API dan UI produk, kategori, unit, supplier, dan pelanggan.
- **Dependensi** — WP-B02, WP-B03, WP-B04.
- **Definition of Done** — Peran yang berizin dapat membuat, membaca, mengubah, dan menonaktifkan master. Referensi histori tetap utuh.
- **Verifikasi** — Uji input, izin, deactivation, dan pembatasan penghapusan data yang dirujuk.

### WP-C02: Inventory engine

- **Tujuan** — Menegakkan integritas saldo dan pergerakan di PostgreSQL.
- **Deliverable** — Pengelolaan gudang, tampilan baca persediaan, service posting internal, saldo unik per pasangan, dan rekonsiliasi.
- **Dependensi** — WP-B02, WP-C01.
- **Definition of Done** — Mutasi atomik menghasilkan pergerakan yang dapat direkonsiliasi. Saldo tidak negatif pada transaksi yang bersaing.
- **Verifikasi** — Uji konkurensi pengurangan, inisialisasi saldo paralel, pembentukan pergerakan, dan rollback pada kegagalan.

### WP-C03: Inventory operations

- **Tujuan** — Mengoperasikan stok per gudang dalam UI.
- **Deliverable** — Stok awal, transfer, penyesuaian berbasis hitungan, histori dokumen, dan tautan riwayat pergerakan ke dokumen.
- **Dependensi** — WP-B04, WP-C02.
- **Definition of Done** — Warehouse dapat mem-posting transfer dan penyesuaian yang valid sekali per dokumen. Manager dapat membacanya.
- **Verifikasi** — Uji posting, penguncian akses, alasan wajib, retry, rollback dua sisi transfer, dan audit.

## Stage D — Purchasing & Sales

**Kriteria penerimaan tahap** — Alur pembelian dan penjualan berjalan dari pesanan sampai posting dan audit. Uji paralel membuktikan batas pemenuhan, saldo nonnegatif, serta tidak adanya mutasi duplikat.

### WP-D01: Purchasing

- **Tujuan** — Mencatat pesanan pembelian dan pemenuhan masuk.
- **Deliverable** — API dan UI purchase order, goods receipt, pemenuhan parsial per baris, harga historis, serta tautan ke pergerakan stok.
- **Dependensi** — WP-C01, WP-C02, WP-B04.
- **Definition of Done** — Purchasing mengonfirmasi pesanan tanpa mutasi stok. Warehouse dapat mem-posting penerimaan valid secara atomik sesuai kebijakan yang disepakati.
- **Verifikasi** — Uji izin terpisah, harga historis, batas pemenuhan, duplikasi, rollback, dan audit.

### WP-D02: Sales

- **Tujuan** — Mencatat pesanan penjualan dan pemenuhan keluar.
- **Deliverable** — API/UI sales order dan goods issue serta keputusan pemenuhan parsial dan koreksi penjualan.
- **Dependensi** — WP-C01, WP-C02, WP-B04.
- **Definition of Done** — Sales mengonfirmasi pesanan tanpa mutasi stok. Warehouse dapat mem-posting pengeluaran valid sekali dan stok harus cukup dalam transaksi.
- **Verifikasi** — Uji harga historis, stok kurang, issue paralel, retry, batas pemenuhan, serta izin terpisah.

### WP-D03: Transaction integration

- **Tujuan** — Memverifikasi operasi pembelian dan penjualan pada mesin stok bersama.
- **Deliverable** — Alur lintas modul dengan integrasi status, mutasi, pergerakan, dan audit.
- **Dependensi** — WP-C03, WP-D01, WP-D02.
- **Definition of Done** — Seluruh alur menghasilkan saldo yang dapat direkonsiliasi dan sumber pergerakan dapat ditelusuri.
- **Verifikasi** — Jalankan skenario beli–transfer–jual dan cek rollback, koreksi yang disepakati, serta referensi audit.

## Stage E — Finance & Reporting

**Kriteria penerimaan tahap** — Manager dapat melihat dashboard dan ringkasan serta mengekspor CSV. Nilai dan baris ekspor cocok dengan data sumber pada filter yang sama, dan akses tanpa izin ditolak.

### WP-E01: Financial summary

- **Tujuan** — Menghitung nilai pembelian dan penjualan operasional.
- **Deliverable** — Definisi metrik dan periode, agregasi eksak, serta tampilan ringkasan.
- **Dependensi** — WP-D03.
- **Definition of Done** — Ringkasan sesuai snapshot nilai pemenuhan terposting, kebijakan koreksi, dan definisi periode yang terdokumentasi.
- **Verifikasi** — Cocokkan angka dengan data uji dan periksa pembulatan, batas tanggal, serta perubahan harga master.

### WP-E02: Dashboard & reports

- **Tujuan** — Menyediakan pemantauan dan ekspor operasional.
- **Deliverable** — Dashboard, filter laporan, tampilan hasil, dan ekspor CSV.
- **Dependensi** — WP-B04, WP-C03, WP-D03, WP-E01.
- **Definition of Done** — Manager bisa melihat indikator dan mengekspor data yang cocok dengan kriteria filter serta hak akses.
- **Verifikasi** — Bandingkan CSV dengan hasil filter, uji format sel yang tidak memicu formula, serta akses tanpa izin.

## Stage F — Security & Integration

**Kriteria penerimaan tahap** — Skenario rilis wajib lulus dan bukti tersedia. Temuan keamanan yang kritis atau tinggi telah ditutup sebelum kandidat dinyatakan siap.

### WP-F01: Security hardening

- **Tujuan** — Memperkuat kontrol akses dan perlindungan data.
- **Deliverable** — Perbaikan terarah pada otorisasi, validasi, konfigurasi rahasia, dan sanitasi audit.
- **Dependensi** — WP-B03, WP-D03, WP-E02.
- **Definition of Done** — Operasi sensitif memiliki pemeriksaan backend. Temuan keamanan kritis atau tinggi yang teridentifikasi ditangani dan diverifikasi.
- **Verifikasi** — Uji penolakan akses, input tidak valid, dan eksposur rahasia dalam respons, log, dan bundle.

### WP-F02: Integration & release testing

- **Tujuan** — Memverifikasi kandidat rilis MVP.
- **Deliverable** — Bukti pengujian lintas modul dan daftar temuan rilis.
- **Dependensi** — WP-F01.
- **Definition of Done** — Seluruh skenario wajib lulus pada kandidat yang sama dan temuan pemblokir telah ditutup.
- **Verifikasi** — Jalankan build, pengujian integrasi dan alur end-to-end utama serta verifikasi regresi yang relevan.

## Stage G — Deployment & Portfolio

**Kriteria penerimaan tahap** — Rilis cloud dapat diakses, smoke test lingkungan rilis lulus, dan materi portofolio serta identitas versi rilis dapat ditinjau.

### WP-G01: Cloud deployment

- **Tujuan** — Menjalankan aplikasi dan database di lingkungan cloud yang dituju.
- **Deliverable** — Deployment frontend/API, konfigurasi lingkungan, migrasi terkendali, dan prosedur pemulihan.
- **Dependensi** — WP-F02.
- **Definition of Done** — Aplikasi dapat diakses dengan HTTPS dan API terhubung melalui konfigurasi yang dikelola.
- **Verifikasi** — Verifikasi health check, smoke test login dan transaksi dengan data demo, serta prosedur pemulihan yang relevan.

### WP-G02: Portfolio readiness

- **Tujuan** — Menyajikan kompetensi dan alur demo yang dapat ditinjau.
- **Deliverable** — Dokumentasi portofolio dan skenario demo aman.
- **Dependensi** — WP-G01.
- **Definition of Done** — Peninjau dapat mengikuti alur demo dan memahami scope, arsitektur, serta batas aplikasi menggunakan data demo.
- **Verifikasi** — Jalankan ulang skenario demo dan periksa tautan, petunjuk, serta eksposur data.

### WP-G03: Final release

- **Tujuan** — Menetapkan rilis portofolio yang dapat ditelusuri.
- **Deliverable** — Versi rilis, catatan rilis, dan bukti pemeriksaan akhir.
- **Dependensi** — WP-G01, WP-G02.
- **Definition of Done** — Versi dan catatan cocok dengan deployment yang diperiksa. Project Manager memperoleh bukti penerimaan rilis.
- **Verifikasi** — Cocokkan commit, CI, deployment, dan tag. Periksa HTTPS, health, dan readiness. Gunakan bukti smoke test sebelumnya ketika source runtime identik.

[Definition of Done umum](DEVELOPMENT_STANDARDS.md#definition-of-done-umum) berlaku di semua tahap.
