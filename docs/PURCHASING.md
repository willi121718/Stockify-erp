# Pembelian dan penerimaan barang

Buka **Pembelian** untuk membuat pesanan pembelian (PO), memproses penerimaan barang (GR), dan meninjau pemenuhan. Satu dokumen memuat hingga 12 produk. Nomor diturunkan dari UUID yang unik di database, dengan awalan `PO-` atau `GR-`.

## Siklus PO dan penerimaan

| Dokumen | Status | Perilaku |
| --- | --- | --- |
| PO | `DRAFT` | Harga, pemasok, gudang tujuan, tanggal, dan kuantitas dapat diedit. |
| PO | `CONFIRMED` | Syarat komersial terkunci dan PO dapat menerima barang. |
| PO | `PARTIALLY_RECEIVED` | Sebagian kuantitas sudah diterima melalui receipt terposting. |
| PO | `RECEIVED` | Semua baris terpenuhi tepat. |
| PO | `CANCELLED` | PO ditutup sebelum ada receipt terposting. Draf receipt terkait masih dapat dibatalkan. |
| GR | `DRAFT` | Baris merujuk produk yang dipesan. Draf dapat diedit atau dibatalkan. |
| GR | `POSTED` | Kuantitas masuk stok, memperbarui pemenuhan PO, dan memiliki movement berreferensi. |
| GR | `CANCELLED` | Penerimaan ditutup dari status draf. |

PO dan draf GR tidak memengaruhi stok. Versi dokumen menghindari perubahan dari tampilan lama. Pemasok harus aktif saat menyimpan dan mengonfirmasi PO. Pemasok pada PO terkonfirmasi menjadi referensi historis. Produk dan gudang tujuan harus aktif ketika receipt diposting. Satuan dasar produk harus tetap cocok dengan satuan historis PO.

Receipt terposting dan isi komersial PO terkonfirmasi bersifat tetap. Pembatalan PO tersedia untuk draf atau PO terkonfirmasi yang belum memiliki receipt terposting. Koreksi receipt terposting dan penutupan sisa pesanan berada di luar alur WP-D01.

## Model dan nominal

`PurchaseOrder` menyimpan satu pemasok, satu gudang tujuan, tanggal, total, versi, dan aktor siklus hidup. `PurchaseOrderItem` menyimpan kuantitas, harga pembelian dan satuan historis, serta subtotal. `GoodsReceipt` merujuk PO sebagai sumber gudang tujuan. `GoodsReceiptItem` merujuk pasangan PO dan produk yang sama melalui foreign key komposit. Kunci komposit melindungi cakupan organisasi, identitas baris, dan retensi histori.

Kuantitas memakai `NUMERIC(18,3)`, dan harga, subtotal, serta total IDR memakai `NUMERIC(18,2)`. Aplikasi mengirim string desimal. Backend menghitung subtotal dari kuantitas milis dan harga sen menggunakan integer eksak. Hasil dikalikan, dibulatkan half-up ke sen per baris, lalu dijumlahkan. Dua baris dengan nilai mentah `0.005` masing-masing menjadi `0.01`, sehingga total `0.02`. Harga nol valid. Harga negatif, lebih presisi dari skala, nominal overflow, dan field total dari klien ditolak.

Harga dan satuan PO tetap mengikuti snapshot. Perubahan harga master tidak mengubah nominal historis. Posting penerimaan tidak menulis harga master.

## Partial receipt dan integrasi stok

Kuantitas diterima dihitung per produk dari receipt berstatus `POSTED`. Sisa diperoleh dari kuantitas pesan dikurangi akumulasi diterima. Draf tidak memesan stok maupun mengalokasikan jatah penerimaan. Penerimaan baru memeriksa kembali sisa PO dalam transaksi. Status menjadi `RECEIVED` hanya ketika semua baris tepat terpenuhi.

Posting mengambil advisory lock organisasi dengan strategi tunggu berbatas WP-C03. Transaksi `ReadCommitted` memanggil `postInventory` dari WP-C02 untuk setiap baris. ID stabil `PURCHASE_RECEIPT:<receipt-id>:<product-id>:IN` menautkan movement ke baris. Stok dan movement, status GR, dan pemenuhan PO berbagi satu transaksi. Retry atas GR terposting mengembalikan hasil tersimpan. Konflik sisa, versi, status, atau lock menghasilkan HTTP `409`.

## API dan akses

| Endpoint | Kontrak |
| --- | --- |
| `/api/purchasing/orders` | GET list dan POST draf. GET/PATCH `/:id`. POST `/:id/confirm` dan `/:id/cancel`. |
| `/api/purchasing/receipts` | GET list dan POST draf. GET/PATCH `/:id`. POST `/:id/post` dan `/:id/cancel`. |
| `/api/inventory/movements` | Filter `referenceType=PURCHASE_RECEIPT` dan `referenceId` menelusuri receipt. |

List menerima `page`, `pageSize`, `search`, `status`, `supplierId`, `warehouseId`, `dateFrom`, dan `dateTo`. List GR juga menerima `orderId`. Search mendukung nomor dokumen lengkap, pemasok, atau keterangan. Filter tanggal GR memakai hari kalender Jakarta. PATCH menerima isi lengkap draf dan `version`. Aksi menerima `{ version }`. PO memakai baris `{ productId, orderedQuantity, unitPrice }`. GR memakai `purchaseOrderId` saat dibuat dan baris `{ productId, receivedQuantity }`; gudang berasal dari PO.

Admin dapat menjalankan kedua alur. Purchasing mengelola PO dan membaca receipt. Warehouse membaca PO yang diperlukan untuk receiving serta mengelola GR. Proyeksi purchasing Warehouse mengecualikan harga, subtotal, dan total, termasuk data bersarang. Manager membaca keduanya dengan nominal. Sales berada di luar akses modul.

## Database development

Migrasi `20261210000500_purchasing` dipasang dengan `migrate deploy` setelah verifikasi target development dan otorisasi. Jalankan pemeriksaan status sebelum dan sesudah deploy dengan konfigurasi TLS dan role terpisah. [Panduan database](DATABASE.md)

RLS membatasi empat tabel ke organisasi aktif. Runtime mendapat SELECT/INSERT, UPDATE kolom header yang dibutuhkan, serta DELETE baris untuk mengganti isi draf. Trigger membatasi transisi, integritas nominal saat konfirmasi, fulfillment, mutasi baris draf, dan referensi movement. Service memvalidasi referensi aktif, batas pemenuhan terbaru, atomisitas lintas dokumen, dan otorisasi HTTP. `anon` dan `authenticated` tidak memiliki izin data purchasing. Privilege movement dari WP-C02 tetap berlaku.

Verifikasi di Tokyo menemukan pembukaan koneksi pooler yang melampaui batas dua detik. Batas pembukaan koneksi API menjadi lima detik. Eksekusi query tetap dibatasi dua detik dengan TLS `verify-full` dan pemisahan role admin serta runtime.

## Bukti verifikasi development

Migrasi WP-D01 berstatus terkini di `stockify-erp-dev`. Uji aktual membuktikan total `3.02` setelah pembulatan per baris, harga historis yang bertahan setelah harga master berubah, penerimaan satu dari dua baris PO, dan pemenuhan lengkap melalui receipt berikutnya. Overflow pada baris kedua menggugurkan seluruh saldo, movement, status GR, serta perubahan pemenuhan PO dalam transaksi tersebut.

PostgreSQL memperlihatkan dua koneksi runtime mencoba lock yang sama pada tiap skenario serentak. Uji mencakup receipt yang bersaing untuk sisa PO, retry posting yang sama, pembatalan PO melawan posting receipt, edit receipt melawan posting, serta pembatalan receipt melawan posting. Chrome memverifikasi Purchasing dan Warehouse dengan PO, receipt, saldo, serta ledger aktual.

Rekonsiliasi independen pada putaran akhir mencocokkan 3 saldo, 5 movement, 5 baris receipt terposting, dan 6 PO dengan nol selisih. Pemeriksaan membandingkan rantai saldo dan urutan pergerakan, referensi dan kuantitas receipt, serta total dan status pemenuhan tiap PO. Cleanup diverifikasi dengan nol fixture tersisa.
