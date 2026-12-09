# Instruksi coding agent

- Verifikasi root Stockify ERP, instruksi yang berlaku, status Git, dan perubahan pengguna sebelum mengedit. Pertahankan pekerjaan yang sudah ada dan stage hanya perubahan work package yang sedang dikerjakan.
- Muat `karpathy-guidelines` sebagai standar utama. Nyatakan asumsi yang memengaruhi hasil, pilih solusi paling sederhana, batasi perubahan, dan verifikasi hasil dengan bukti.
- Kerjakan satu work package dalam satu rangkaian yang terverifikasi. Gunakan mode normal untuk arsitektur, keputusan besar, tinjauan keamanan, dan hasil akhir. `$caveman` opsional untuk prompt rutin implementasi, debugging, dan testing.
- Ikuti [scope produk](docs/PRODUCT_SCOPE.md), [arsitektur](docs/ARCHITECTURE.md), [aturan bisnis](docs/BUSINESS_RULES.md), [roadmap](docs/ROADMAP.md), dan [standar pengembangan](docs/DEVELOPMENT_STANDARDS.md). Angkat konflik material ke Project Manager.
- Semua akses database bisnis melalui Express. Validasi dan otorisasi dilakukan di backend dengan deny by default. Jaga transaksi stok atomik, aman terhadap konkurensi serta duplikasi, dan lindungi histori serta rahasia.
- WP-A01 terbatas pada dokumentasi baseline dan checkpoint Git lokal. Hindari scaffolding, instalasi dependensi, kode aplikasi, koneksi database, skema, migrasi, Docker, dan push. Berhenti setelah laporan WP-A01. Mulai WP-B01 hanya sebagai penugasan tersendiri.
- Tinjau diff yang di-stage dan cek potensi rahasia sebelum komit. Laporkan hasil aktual, batas verifikasi, dan status penerimaan Project Manager secara terpisah.
