# Integrasi transaksi

Purchasing, operasi inventaris, dan Sales memakai saldo yang sama per organisasi, produk, dan gudang. PO dan SO mencatat kuantitas serta ketentuan pesanan. Stok berubah ketika receipt, issue, transfer, stok awal, atau penyesuaian diposting melalui Inventory Engine. Konfirmasi SO tidak mereservasi stok.

## Alur dan penelusuran

1. Konfirmasi PO 100 di Gudang Utama. Terima 60 lalu 40 melalui dua Goods Receipt.
2. Transfer 30 ke Gudang Cabang. Satu baris transfer menghasilkan dua movement dengan delta berlawanan.
3. Konfirmasi SO 50 dari Gudang Utama. Keluarkan 20 lalu 30 melalui dua Goods Issue.
4. Catat hasil hitung fisik Gudang Cabang sebanyak 28. Penyesuaian menghasilkan delta -2 dengan alasan dan referensi transfer. SO tetap terpenuhi dan PO tetap diterima.

Detail PO/SO menautkan pemenuhan terposting dan GR/GI menunjuk balik ke pesanan. Baris GR/GI menampilkan ID dan urutan movement yang ditemukan melalui `referenceType`, `referenceId`, dan `referenceLine`. Pada transfer, penyesuaian dan stok awal, tautan Riwayat Stok membuka movement dari dokumen tersebut. Riwayat Stok menautkan kembali ke detail dokumen. Link riwayat tampil bagi peran yang berhak membacanya. Proyeksi dokumen untuk Warehouse mengecualikan nominal, termasuk data bersarang. Sales tidak memperoleh harga beli atau biaya internal.

Daftar dan detail menggunakan permintaan API saat rute dibuka. Tombol posting memuat ulang detail terdampak. Membuka kembali formulir pengeluaran membaca sisa SO dan saldo yang tersedia. Sebelum mutasi, backend memeriksa lagi stok aktual di bawah lock organisasi. Umpan balik aksi mengikuti dokumen asal. Rujukan kontrak tersedia di [Purchasing](PURCHASING.md), [Sales](SALES.md), dan [Operasi Inventaris](INVENTORY_OPERATIONS.md).

## Integritas satuan dan koreksi

Perubahan ID satuan dasar diperbolehkan sampai produk memiliki movement atau pernah tercantum pada PO/SO terkonfirmasi. Penolakan HTTP 409 berlaku juga saat saldo kembali nol dan saat pesanan pernah dikonfirmasi lalu dibatalkan. HTTP API mengecek guard di dalam lock organisasi yang dipakai oleh konfirmasi dan posting. Riwayat komersial membaca snapshot harga serta kode/nama satuan pada baris pesanan. Inventory Engine tetap menggunakan satuan dasar yang sama untuk ledger. Mengubah label master dapat mengubah tampilan label saat ini pada inventaris, sementara snapshot komersial tetap mengikuti pesanan.

Jika kuantitas fisik berbeda, buat penyesuaian dengan alasan dan referensi yang dapat ditelusuri. Snapshot kuantitas dan posting sequence dipakai untuk menolak hitungan yang sudah kedaluwarsa. Penyesuaian hanya mencatat koreksi fisik. Riwayat penerimaan, pengeluaran, dan pemenuhan tetap berlaku. Konversi satuan, retur, dan pembalikan pemenuhan berada di luar paket ini.

## Sumber data Tahap E

| Sumber | Join dan field yang tersedia | Status dan waktu kandidat |
| --- | --- | --- |
| Pesanan pembelian dan penjualan | `purchase_order`/`sales_order` ke baris melalui organisasi dan ID pesanan. Harga historis `unit_price`, `ordered_quantity`, `subtotal`, `total_amount`, satuan snapshot, supplier/customer dan gudang. | Pesanan terkonfirmasi dan status pemenuhan. `order_date`, `confirmed_at`, serta `cancelled_at` untuk menilai pembatalan. |
| Penerimaan dan pengeluaran | `goods_receipt_item`/`goods_issue_item` ke header serta baris pesanan dengan organisasi, ID pesanan, dan produk. `received_quantity`/`issued_quantity` berasal dari baris pemenuhan. Harga berasal dari baris pesanan yang dirujuk. | Pemenuhan `POSTED`. `posted_at` untuk periode aktivitas. `created_at` tersedia untuk histori pembuatan. |
| Saldo, ambang stok, dan gudang | `inventory_balance` ke `product` dan `warehouse` melalui organisasi dan ID. `quantity_on_hand`, `posting_sequence`, `minimum_stock` dan `is_active`. | Saldo dan status master terkini. `updated_at` menunjukkan waktu pembaruan. |
| Histori stok | `stock_movement` ke produk dan gudang melalui organisasi. `quantity_before`, `quantity_delta`, `quantity_after`, urutan, aktor, jenis dan ID referensi serta baris sumber. | `created_at` pada movement dan `posted_at` dari dokumen asal. Transfer dihitung sebagai pasangan debit/kredit stok. |

Saldo inventaris menyimpan keadaan terkini. Ledger diperlukan untuk menelusuri perubahan historis. Nominal header mewakili seluruh pesanan. WP-E01 menetapkan alokasi kumulatif nilai pemenuhan parsial dan batas periode bisnis. [Ringkasan keuangan](FINANCIAL_SUMMARY.md) Data transaksi ini belum mencakup invoice, pembayaran, kewajiban, atau valuasi untuk menghitung COGS, laba, piutang, utang, dan arus kas. WP-E02 dapat memakai dimensi produk, gudang, dan partner untuk filter serta identitas dokumen dan timestamp untuk penelusuran.

## Uji integrasi yang dapat diulang

Jalankan di root workspace dengan Node 24, Prisma Client ter-generate, serta `apps/api/.env` lokal yang menunjuk ke `stockify-erp-dev`. Admin dan runtime memakai koneksi terpisah dengan TLS verify-full dan CA proyek. Perintah wajib mendapat otorisasi owner untuk fixture development dan cleanup administratif. Skrip memvalidasi target sebelum membuat fixture. Tes unit root tidak mengimpor atau menjalankan skrip ini.

```powershell
npm.cmd run build -w @stockify/api
node apps/api/test/integration/transactions.cloud.mjs --allow-development-fixtures
```

Tambahkan `--browser` untuk menjalankan Chrome aktual pada paket yang sama. `--browser-only` menjalankan ulang alur Chrome dengan fixture baru. `--snapshot-only` memverifikasi penolakan penyesuaian ketika receipt mengubah saldo sesudah snapshot. Opsi Chrome memerlukan Google Chrome terpasang di Windows. Tangkapan layar disimpan di `tmp/`. Pengujian memeriksa bahwa seluruh fixture berada dalam cakupan ID akun dan tag acak, memakai koneksi admin baru untuk fase administratif, serta menutup listener dan koneksi pada akhir percobaan. Cleanup terbatas pada fixture uji.


## Hasil skenario utama di Supabase development

| Langkah | Expected Utama / Cabang | Aktual Utama / Cabang | Movement kumulatif | Status atau hasil aktual |
| --- | --- | --- | ---: | --- |
| Awal | 0.000 / 0.000 | 0.000 / 0.000 | 0 | Tidak ada saldo aktif untuk produk fixture |
| 1. Konfirmasi PO 100 | 0.000 / 0.000 | 0.000 / 0.000 | 0 | PO CONFIRMED |
| 2. Posting GR 60 | 60.000 / 0.000 | 60.000 / 0.000 | 1 | PO PARTIALLY_RECEIVED |
| 3. Posting GR 40 | 100.000 / 0.000 | 100.000 / 0.000 | 2 | PO RECEIVED |
| 4. Transfer 30 | 70.000 / 30.000 | 70.000 / 30.000 | 4 | Satu transfer, delta -30.000 dan +30.000 |
| 5. Konfirmasi SO 50 | 70.000 / 30.000 | 70.000 / 30.000 | 4 | SO CONFIRMED |
| 6. Posting GI 20 | 50.000 / 30.000 | 50.000 / 30.000 | 5 | SO PARTIALLY_FULFILLED |
| 7. Posting GI 30 | 20.000 / 30.000 | 20.000 / 30.000 | 6 | SO FULFILLED |
| 8. Penyesuaian Cabang ke 28 | 20.000 / 28.000 | 20.000 / 28.000 | 7 | Delta -2.000, total 48.000 |

Draf PO dan SO mempertahankan saldo dan jumlah movement. Otorisasi runtime dan admin memakai koneksi terpisah dengan TLS verify-full. Skema berada pada checkpoint migrasi WP-D02. Liveness dan readiness HTTP 200.


## Konkurensi dan rekonsiliasi awal

1. GI 7.000 dan transfer 6.000 bersaing untuk stok awal 10.000. Transfer menang. GI mendapat HTTP 409 dan transfer HTTP 200. Saldo akhir 4.000 di Utama dan 6.000 di Cabang, dengan sepasang movement. SO tetap CONFIRMED.
2. Penyesuaian dari 0.000 ke 4.000 mendapat sequence 1, disusul GR 5.000 pada sequence 2. Keduanya HTTP 200. Saldo akhir 9.000 mengikuti urutan yang terbukti dari ledger.
3. Dari stok awal 5.000, GI 4.000 berjalan pada sequence 2 dan GR 3.000 pada sequence 3. Keduanya HTTP 200. Saldo 5.000 → 1.000 → 4.000 cocok dengan rantai movement dan pemenuhan.

Untuk setiap race, dua transaksi runtime benar-benar terlihat menunggu advisory lock PostgreSQL. SQL independen memeriksa 7 saldo, 17 movement, dan 9 pesanan, termasuk draf transaksi untuk Chrome. Ada 4 baris GR, 3 baris GI, 2 baris transfer, dan 6 baris adjustment atau stok awal terposting. Selisih saldo, referensi movement, urutan, dan pemenuhan masing-masing nol. Dataset utama memiliki tepat 2 saldo, total 48.000, dan 7 movement.

Pengujian API membuktikan histori harga PO dan SO bertahan setelah harga master berubah, pergantian satuan masih bisa dilakukan pada produk tanpa histori, dan perubahan satuan ditolak pada produk yang memiliki PO/SO terkonfirmasi tanpa saldo atau movement historis dengan saldo akhir nol. Deaktivasi produk/gudang saat bersaldo positif dan pembatalan posting ditolak. Akses silang Purchasing dan Sales ditolak, Warehouse dapat mengeksekusi stok tanpa melihat nominal, Manager membaca dokumen, dan Admin menjalankan alur yang diizinkan.

Uji snapshot terarah mengambil hitungan saat saldo 0.000, lalu mem-posting GR 5.000 sebelum penyesuaian. PostgreSQL mencatat sequence 1 dan API menolak posting penyesuaian dengan HTTP 409. Saldo tetap 5.000, adjustment tetap DRAFT, dan tidak ada movement penyesuaian. Rekonsiliasi fixture memeriksa 1 saldo, 1 movement dan 1 PO, semuanya tanpa selisih.

## Bukti Chrome dan cleanup

Chrome aktual membuka PO dan SO yang dibuat melalui API, mem-posting GR 10.000, transfer 3.000, dan GI 3.000, lalu menelusuri tautan dua arah dari riwayat ke dokumen. Form GI menunjukkan 0.000 di Cabang sebelum transfer dan 3.000 setelah dibuka ulang. Inventaris kemudian menunjukkan 7.000 di Utama dan 0.000 di Cabang. Chrome juga memverifikasi notifikasi tetap terikat dokumen, route Purchasing ditolak untuk Sales, dan detail SO lengkap dapat digunakan pada viewport 390 px dengan tema gelap.

Percobaan browser pertama mem-posting transaksi fixture tetapi mencoba mengikuti tautan SO sebelum detail GI selesai dimuat. Otomasi kini menunggu tautan tujuan. Putaran Chrome terarah lulus dan SQL memeriksa 2 saldo, 4 movement, serta 2 pesanan dengan nol selisih. Lima tangkapan layar nyata disimpan di direktori lokal tmp yang dikecualikan dari Git. Semua akun, sesi, master, dokumen, saldo, dan movement fixture dibersihkan. API, Prisma, Vite, dan Chrome berhenti. Fingerprint 23 tabel baseline cocok setelah cleanup. Pemeriksaan cloud menggunakan skema terpasang dan tidak menjalankan migrasi baru.

## Pemeriksaan lokal

Typecheck, lint, 75 tes otomatis dengan satu Vitest worker (52 API dan 23 web), dan production build lulus. Runner cloud menolak eksekusi tanpa opt-in. Peringatan deprecation dari pg muncul pada koneksi aktual. Pengujian dan cleanup selesai, dengan dependensi tetap sesuai baseline.
