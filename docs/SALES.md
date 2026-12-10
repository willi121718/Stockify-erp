# Sales Order dan Goods Issue

Menu **Penjualan** memuat pesanan dan pengeluaran barang. Sales membuat dan mengonfirmasi pesanan. Warehouse memilih baris dengan sisa, mengisi kuantitas, dan mem-posting draf. Admin dapat menjalankan kedua alur. Manager dapat membaca histori. Form menampilkan sisa SO, stok tersedia saat data dimuat, dan kuantitas pengeluaran.

## Model dan lifecycle

| Entitas | Identitas dan referensi |
| --- | --- |
| `SalesOrder` | Nomor SO berasal dari UUID. Header menyimpan pelanggan, gudang asal, tanggal, catatan, total, versi, serta aktor dan waktu transisi. |
| `SalesOrderItem` | Identitas baris terdiri dari organisasi, SO, dan produk. Baris menyimpan kuantitas, harga jual, subtotal, dan snapshot satuan. |
| `GoodsIssue` | Nomor GI berasal dari UUID. Gudang asal mengikuti SO. Header menyimpan referensi surat jalan opsional, catatan, versi, serta aktor dan waktu transisi. |
| `GoodsIssueItem` | Identitas terdiri dari organisasi, GI, dan produk. Foreign key komposit mengikatnya ke baris SO yang sama. Movement memakai `SALES_ISSUE`, ID GI, dan ID produk. |

- SO dapat diedit saat `DRAFT`. Konfirmasi memvalidasi pelanggan, gudang, produk, dan identitas satuan, lalu mengunci ketentuan pesanan. SO tidak memutasi atau mereservasi saldo. Penonaktifan pelanggan setelah konfirmasi tidak membatalkan pesanan.
- SO `DRAFT` atau `CONFIRMED` dapat dibatalkan sebelum ada GI terposting. Posting mengubah SO menjadi `PARTIALLY_FULFILLED` atau `FULFILLED`. SO selesai ketika setiap baris mencapai kuantitas pesanannya.
- GI `DRAFT` dapat dibuat, diedit, atau diposting melalui SO `CONFIRMED` atau `PARTIALLY_FULFILLED`. Hanya GI `POSTED` yang dihitung untuk pemenuhan. Draf dari SO yang dibatalkan masih dapat dibatalkan. Produk dan gudang harus aktif saat posting.
- Dokumen memuat maksimum 12 produk unik. GI terposting dan ketentuan SO terkonfirmasi dipertahankan. Pembatalan GI berlaku untuk draf. Pengembalian dan pembalikan dokumen berada di luar alur ini. Penyesuaian stok beralasan mengikuti prosedur persediaan. [Operasi inventaris](INVENTORY_OPERATIONS.md)

## Nominal historis

Kuantitas memakai `NUMERIC(18,3)`. Harga jual, subtotal, dan total IDR memakai `NUMERIC(18,2)`. API memakai string desimal. Form mengisi harga jual master saat produk dipilih. Sales atau Admin dapat menyesuaikannya selama draf. Backend memakai bilangan bulat berskala, membulatkan half-up setiap subtotal, lalu menjumlahkan subtotal. Nilai `0.005 × 1.00` dan `0.001 × 5.00` masing-masing menghasilkan `0.01` dengan total `0.02`. Harga nol sah. Harga negatif, presisi berlebih, overflow, atau total kiriman klien ditolak. Perubahan harga dan nama satuan master tidak mengubah snapshot terkonfirmasi. GI membaca harga historis dari SO. Posting tidak memperbarui harga jual produk.

## Posting dan konkurensi

Satu transaksi `ReadCommitted` mengambil advisory lock organisasi yang dipakai Inventory Engine. Edit dan aksi memakai `version`. Service menghitung ulang sisa SO per baris. Engine memeriksa saldo aktual dan menulis delta negatif. Konflik sisa atau saldo menghasilkan HTTP 409. Kegagalan satu baris membatalkan perubahan saldo, movement, status GI, dan pemenuhan SO.

Identitas `SALES_ISSUE:<issueId>:<productId>:OUT` stabil per baris. Retry setelah posting mengembalikan GI dengan movement yang sama. Posting sequence mengikuti saldo per produk dan gudang. Lock organisasi juga melindungi SO berbeda yang bersaing untuk saldo yang sama. Batas tunggu lock serta timeout koneksi dan query mengikuti Inventory Engine. [Inventory Engine](INVENTORY_ENGINE.md)

## Otorisasi dan database

| Peran | SO | GI | Nominal |
| --- | --- | --- | --- |
| `ADMIN` | Baca, buat, edit draf, konfirmasi, batalkan | Baca, buat, edit draf, posting, batalkan draf | Harga jual historis, subtotal, total |
| `SALES` | Baca, buat, edit draf, konfirmasi, batalkan | Baca | Harga jual historis, subtotal, total |
| `WAREHOUSE` | Baca referensi pemenuhan | Baca, buat, edit draf, posting, batalkan draf | Field finansial dihilangkan, termasuk relasi bersarang |
| `MANAGER` | Baca | Baca | Harga jual historis, subtotal, total |
| `PURCHASING` | Akses ditolak | Akses ditolak | Akses ditolak |

Proyeksi Sales mengecualikan harga beli dan biaya internal. Express memvalidasi sesi, origin mutasi, kewajiban mengganti password, dan organisasi.

Migrasi aditif memasang RLS dan foreign key berlingkup organisasi pada empat tabel. Role `anon` dan `authenticated` tidak mendapat akses. Runtime mendapat `SELECT`, `INSERT`, serta `UPDATE` pada kolom header yang disetujui. Baris dapat ditambah atau dihapus selama draf. Runtime tidak dapat menghapus header, mengubah baris, atau mengubah dan menghapus ledger. Trigger memeriksa versi, status, batas baris, ketentuan komersial, total terkonfirmasi, referensi movement negatif, dan pemenuhan. Constraint trigger saat commit mengikat movement ke GI terposting dan GI ke status SO yang konsisten. Service memvalidasi payload, referensi aktif, sisa, saldo, dan retry. Development memakai kredensial admin dan runtime terpisah, CA lokal, TLS verify-full pada session pooler, dan Data API yang dinonaktifkan pada konfigurasi proyek.

## Kontrak API

| Rute | Operasi |
| --- | --- |
| `/api/sales/orders` | `GET` daftar atau `POST` draf dengan `customerId`, `warehouseId`, `orderDate`, `expectedDeliveryDate?`, `notes?`, `items[{productId, orderedQuantity, unitPrice}]`. |
| `/api/sales/orders/:id` | `GET` detail atau `PATCH` isi draf dengan `version`. Detail memuat kuantitas pesan, dikeluarkan, sisa, stok aktual, dan GI terposting. |
| `/api/sales/orders/:id/confirm` dan `/cancel` | `POST {version}`. |
| `/api/sales/issues` | `GET` daftar atau `POST` draf dengan `salesOrderId`, `deliveryRef?`, `notes?`, `items[{productId, issuedQuantity}]`. |
| `/api/sales/issues/:id` | `GET` detail atau `PATCH` isi draf dengan `version`, `deliveryRef?`, `notes?`, dan `items`. Detail memuat gudang, aktor, waktu posting, dan movement per baris terposting. |
| `/api/sales/issues/:id/post` dan `/cancel` | `POST {version}`. |

Daftar mengembalikan `items`, `total`, `page` dan `pageSize`. Filter mencakup `search` (nomor lengkap, kode/nama pelanggan, atau catatan), `status`, `customerId`, `warehouseId`, `dateFrom` dan `dateTo`. GI juga menerima `orderId`, pencarian surat jalan, dan batas tanggal Asia/Jakarta untuk waktu pembuatan. Urutan terbaru menggunakan ID sebagai tie-breaker. Detail dan mutasi mengembalikan `{ item }`. API memakai 400 untuk input invalid, 401 untuk sesi invalid, 403 untuk akses ditolak, 404 untuk dokumen tidak ditemukan, dan 409 untuk konflik bisnis atau versi. Riwayat stok menerima `referenceType=SALES_ISSUE&referenceId=<id GI>`.


## Bukti verifikasi

Prisma validate dan generate lulus. Migrasi `20261210000600_sales` terpasang melalui `migrate deploy` pada `stockify-erp-dev`. Status Prisma berubah dari pending menjadi terkini setelah deploy. Pemeriksaan awal memverifikasi identitas proyek, Organization IDR/Asia/Jakarta, TLS dengan CA proyek, dan fingerprint 19 tabel baseline. Pemeriksaan cloud mengonfirmasi 12 kebijakan RLS pada empat tabel dan 15 kombinasi privilege efektif untuk empat tabel Sales serta ledger. Liveness dan readiness masing-masing HTTP 200.

Typecheck, lint, 75 tes otomatis dengan satu Vitest worker (52 API dan 23 web), serta production build lulus.

Pengujian API aktual memverifikasi pembuatan, edit draf, konfirmasi tanpa reservasi dan tanpa stok, pembatalan, edit GI draf, RBAC, HTTP 401/403, CSRF, filter dan paginasi, serta penolakan nominal atau kolom sistem kiriman klien. GI satu baris sebesar 2.000 menurunkan saldo pertama dari 5.000 menjadi 3.000. GI dua baris berikutnya menurunkan saldo pertama dan kedua menjadi 0.000, lalu SO berubah menjadi FULFILLED. Harga historis 0.25 dan nama satuan lama bertahan setelah perubahan master. Nilai jual master 99.11 tetap ketika GI berhasil. Pelanggan nonaktif setelah konfirmasi tidak menghalangi posting. Cleanup putaran tersebut memverifikasi residual nol dan fingerprint 19 tabel baseline sama dengan kondisi sebelum migrasi.

Database menolak perubahan SO terkonfirmasi, edit atau penghapusan GI terposting, detail lintas SO, status pemenuhan palsu, serta UPDATE/DELETE ledger oleh runtime. Uji referensi memakai produk dan gudang bersaldo nol agar keduanya dapat dinonaktifkan melalui aturan inventaris normal. Kedua skenario menolak aksi dengan HTTP 409 dan tanpa tambahan movement.

Uji PostgreSQL aktual memverifikasi dua transaksi menunggu advisory lock secara serentak pada masing-masing dari enam skenario. Dua GI sebesar 4.000 untuk sisa satu SO sebesar 5.000 menghasilkan HTTP 200/409 dan satu movement. Dua SO sebesar 5.000 yang bersaing untuk stok 6.000 menghasilkan HTTP 200/409 dengan saldo akhir 1.000 dan satu movement. Dua posting untuk GI yang sama menghasilkan HTTP 200/200 dan respons yang sama dengan satu pengurangan 2.000. Pembatalan SO versus posting GI, edit GI versus posting, dan pembatalan GI versus posting masing-masing menghasilkan HTTP 200/409 dengan state yang konsisten.

Dua uji rollback aktual memaksa kegagalan pada baris kedua. Skenario pertama kekurangan stok. Skenario kedua memicu penolakan INSERT oleh trigger ledger dengan identitas operasi yang tidak sah melalui instrumentasi lokal fixture. Kedua saldo kembali ke nilai awal, tidak ada movement parsial, GI tetap DRAFT, dan SO tetap CONFIRMED.

Rekonsiliasi SQL independen memeriksa rantai sebelum/delta/sesudah, posting sequence, saldo versus jumlah delta, kesesuaian movement dengan baris GI terposting, serta kuantitas dan status SO. Putaran integrasi dan konkurensi memeriksa 14 saldo, 21 movement, 7 baris GI terposting dari 7 GI, dan 13 SO. Putaran browser terisolasi memeriksa 2 saldo, 4 movement, 2 baris GI terposting dari 2 GI, dan 2 SO. Kedua putaran melaporkan nol selisih saldo, movement, atau pemenuhan. Seluruh akun, sesi, master, dokumen, saldo, dan movement fixture dibersihkan. Fingerprint 19 tabel baseline cocok sesudah cleanup.

Chrome memverifikasi Sales membuat dan mengonfirmasi SO, Warehouse memproses 1.005 dan 2.000 hingga saldo 0.000, pesan stok kurang dan sisa terlampaui, pemuatan ulang riwayat dan saldo, pembatasan peran, serta tampilan 390 px dalam tema gelap. Screenshot pengujian tersimpan di direktori lokal tmp yang diabaikan Git. API, Vite, dan Chrome uji dihentikan.

Pemeriksaan akhir Chrome juga memastikan notifikasi sukses tetap mengikuti dokumen yang memicu aksi dan hilang saat pengguna membuka detail atau draf lain. Typecheck, lint, lima tes navigasi terarah, dan production build kembali lulus setelah perbaikan tersebut.
