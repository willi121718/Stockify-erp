# Operasi stok

Admin dan Warehouse dapat membuat, mengubah, mem-posting, serta membatalkan draf melalui halaman **Stok Awal**, **Penyesuaian Stok**, dan **Transfer Gudang**. Manager dapat melihat dokumen dan **Riwayat Stok**. Purchasing dan Sales tetap dapat membaca gudang serta saldo.

## Draf dan histori

| Status | Perilaku |
| --- | --- |
| `DRAFT` | Dapat diedit, diposting, atau dibatalkan menurut izin. Stok belum berubah dan belum direservasi. |
| `POSTED` | Header, baris, dan movement dipertahankan. Permintaan posting ulang mengembalikan hasil yang sama. |
| `CANCELLED` | Draf ditutup tanpa perubahan stok. |

Jika dokumen terposting perlu dikoreksi, buat dokumen baru beralasan dan cantumkan ID dokumen asal pada catatan bila relevan. Header menyimpan pelaku dan waktu pembuatan, posting, atau pembatalan. Riwayat menampilkan aktor dengan ID serta nama, urutan posting, kuantitas sebelum dan sesudah, delta, dan tautan dokumen.

`StockAdjustment` dan `StockAdjustmentItem` menyimpan stok awal serta penyesuaian berbasis hitungan. `StockTransfer` dan `StockTransferItem` menyimpan gudang asal, gudang tujuan, dan kuantitas. ID header adalah UUID. Kunci baris terdiri dari organisasi, dokumen, dan produk. Produk yang sama hanya muncul satu kali per dokumen. UUID produk menjadi identitas baris dalam referensi movement. Foreign key komposit mengikat referensi ke organisasi dan melindungi histori.

## Aturan posting

- **Stok awal** membutuhkan alasan, produk/gudang aktif, kuantitas positif, saldo nol, dan pasangan produk–gudang tanpa movement. Pasangan yang pernah bergerak dan kembali ke nol memakai penyesuaian.
- **Penyesuaian** merekam kuantitas fisik, kuantitas tercatat, dan `postingSequence`. Frontend membaca kedua nilai stok dari API dan mengirim snapshot bersama hitungan. Backend memvalidasi snapshot saat simpan dan saat posting. Jika kuantitas atau sequence berubah, segarkan saldo pada formulir, tinjau kembali hitungan, simpan, lalu posting versi baru. Formulir menampilkan pratinjau selisih setelah snapshot cocok dengan saldo terbaru. Delta dihitung dengan `Prisma.Decimal` dari hitungan fisik dikurangi saldo. Baris tanpa perubahan dilewati. Dokumen tanpa selisih mendapat `409` dan tetap draf.
- **Transfer** memerlukan gudang aktif yang berbeda, produk aktif, kuantitas positif, dan saldo asal yang cukup saat posting. Satu baris menghasilkan satu movement keluar dan satu masuk dengan delta berlawanan dan referensi bersama. Kedua sisi masuk ke transaksi database yang sama, termasuk penyimpanan status dokumen. Kegagalan satu sisi atau baris membatalkan semuanya.

Dokumen mengambil advisory lock organisasi dari WP-C02 di awal transaksi `ReadCommitted`. Jika lock sedang dipegang, WP-C03 mencoba mendapatkan lock yang sama tanpa memblokir satu query, dengan jeda 100 ms dan batas tunggu sekitar delapan detik. Dokumen yang masih antre mendapat `409` dan dapat dicoba ulang. Semua penulisan saldo memakai `postInventory` pada transaksi yang sama. Setiap movement memakai kunci `<tipe>:<id-dokumen>:<id-produk>:<IN|OUT>` yang unik di organisasi. Pemanggil membaca status terbaru setelah mendapat lock. Satu dokumen dibatasi 12 produk.

## Kontrak API

Untuk `/api/inventory/adjustments` dan `/api/inventory/transfers`, gunakan GET/POST pada koleksi, GET/PATCH pada `/:id`, dan POST pada `/:id/post` serta `/:id/cancel`. List menerima `page`, `pageSize`, `search`, `status`, dan `warehouseId`. List penyesuaian juga menerima `operationType=OPENING_STOCK|STOCK_ADJUSTMENT`. Pencarian mendukung ID lengkap, gudang, dan keterangan.

- Buat stok awal dengan `operationType: OPENING_STOCK`, `warehouseId`, `reason`, dan `items` berisi `productId` serta `countedQuantity`.
- Buat penyesuaian dengan `operationType: STOCK_ADJUSTMENT` dan tambahan `expectedQuantity` serta `expectedSequence` pada baris. GET saldo dengan `warehouseId` dan `productId` memberi `quantityOnHand` serta `postingSequence`. Pasangan tanpa baris memakai snapshot `0.000` dan `0`.
- Buat transfer dengan `sourceWarehouseId`, `destinationWarehouseId`, dan `items` berisi `productId` serta `quantity`. Catatan bersifat opsional pada kedua koleksi.
- PATCH menerima isi lengkap draf dan `version`. Tipe penyesuaian tetap sesuai tipe saat dibuat. POST aksi menerima `{ version }`. Klien mengambil versi dari respons terakhir. Konflik versi, status, saldo, atau snapshot menghasilkan HTTP `409`.
- `GET /api/inventory/movements` menerima `referenceType` dan `referenceId` untuk menelusuri dokumen. Kuantitas dikirim sebagai string desimal. Organisasi dan aktor diperoleh dari sesi.

## Database dan verifikasi

Migrasi `20261210000400_inventory_operations` menerapkan RLS pada empat tabel. Pakai prosedur status, `migrate deploy`, dan status akhir dengan admin terpisah serta TLS `verify-full` setelah identitas development diverifikasi. [Konfigurasi database](DATABASE.md)

Runtime diberi SELECT/INSERT pada header dan baris. UPDATE header dibatasi pada kolom perubahan draf dan metadata siklus dokumen. DELETE baris dipakai untuk mengganti isi draf. Trigger runtime membatasi transisi status dan perubahan baris pada draf. CHECK menegakkan validitas kuantitas, alasan, metadata status, dan gudang berbeda. Trigger movement memeriksa referensi dokumen, arah, gudang, serta kuantitas. Service menegakkan snapshot terkini, kelengkapan semua baris terposting, dan atomisitas. Hak UPDATE, DELETE, dan TRUNCATE movement tetap dibatasi sesuai WP-C02.

Verifikasi pengembangan memakai satu worker Vitest dengan timeout 15 detik serta satu instance Chrome. Suite, build, transaksi PostgreSQL, browser, rekonsiliasi, dan cleanup dijalankan berurutan. Verifikasi SQL membandingkan saldo dengan jumlah movement, rantai urutan, dan movement yang diharapkan dari baris dokumen terposting.

## Bukti di Supabase development

`migrate deploy` berhasil dan status akhir terkini. PostgreSQL memperlihatkan dua koneksi runtime mencoba lock organisasi pada masing-masing dari enam skenario serentak. Uji penambahan ke saldo tujuan maksimum membatalkan pengurangan asal, movement, dan perubahan status dokumen dalam transaksi yang sama.

Chrome memverifikasi posting tiga tipe dokumen, peninjauan snapshot penyesuaian yang stale, riwayat berreferensi, hak baca Manager, tema gelap, dan viewport 390 px. Rekonsiliasi sesudah smoke memeriksa 9 saldo, 15 movement, 11 dokumen terposting, dan 3 pasangan transfer dengan nol selisih. Cleanup fixture diverifikasi secara terpisah sesudah browser dan API dihentikan.
