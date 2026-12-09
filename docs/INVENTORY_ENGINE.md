
# Gudang dan inventory engine

WP-C02 menyediakan pengelolaan gudang dan tampilan **Inventaris** untuk saldo per produk dan gudang. Pengguna dengan izin pergerakan dapat membuka riwayat dan menyaring arah masuk atau keluar. Pencarian SKU atau nama produk, filter gudang, dan paginasi dijalankan oleh API.

Alur pengguna untuk stok awal, hitungan fisik, transfer, dan riwayat dokumen dijelaskan di [panduan operasi stok](INVENTORY_OPERATIONS.md).

## Siklus gudang

Admin dan Warehouse dapat membuat, mengubah, menonaktifkan, serta mengaktifkan kembali gudang. Kode dinormalisasi menjadi huruf kapital dan unik dalam organisasi. Alamat dan deskripsi opsional. Gudang maupun produk hanya dapat dinonaktifkan jika seluruh saldo terkait nol. Data master dan referensi yang sudah tercatat dipertahankan untuk histori.

| Endpoint | Akses |
| --- | --- |
| `GET /api/warehouses` dan `GET /api/warehouses/:id` | Semua peran |
| `POST /api/warehouses` dan `PATCH /api/warehouses/:id` | Admin, Warehouse |
| `GET /api/inventory/balances` | Semua peran |
| `GET /api/inventory/movements` | Admin, Warehouse, Manager |

Endpoint list menerima `page`, `pageSize`, dan `search`. Gudang juga menerima `status=all|active|inactive`. Saldo dan pergerakan menerima `warehouseId` dan `productId`. Pergerakan juga menerima `movementType=INCREASE|DECREASE`. API mengambil organisasi dari sesi, mengirim kuantitas sebagai string tiga desimal, dan membatasi identitas pelaku pada ID serta nama. Harga beli dikecualikan dari kedua respons inventaris.

## Model dan rekonsiliasi

- `Warehouse` menyimpan identitas dan status gudang. `InventoryBalance` memiliki satu baris per organisasi, gudang, dan produk.
- `StockMovement` menyimpan delta bertanda, saldo sebelum dan sesudah, arah, pelaku, waktu, kunci operasi, dan referensi opsional. Foreign key komposit menjaga konsistensi organisasi dan memakai tindakan restriktif untuk mempertahankan histori.
- PostgreSQL memakai `NUMERIC(18,3)`. Saldo harus nonnegatif, delta harus bukan nol dan searah dengan tipe, serta saldo sesudah harus sama dengan saldo sebelum ditambah delta. Prisma memakai `Decimal` untuk perhitungan eksak.
- Rekonsiliasi setiap pasangan dengan urutan `postingSequence`. Saldo sebelum pergerakan pertama harus nol. Saldo sesudah setiap pergerakan harus sama dengan saldo sebelum pergerakan berikutnya. Urutan harus berkesinambungan, sequence terakhir harus sama dengan sequence saldo, dan jumlah semua delta harus sama dengan saldo terkini. Urutan sequence menghindari ambiguitas ketika timestamp sama.

## Kontrak posting internal

Panggil `postInventory(tx, input)` dengan Prisma interactive transaction berisolasi `ReadCommitted`. Input internal memuat organisasi, ID gudang dan produk, pelaku, `operationId`, tipe, delta dalam bentuk string, dan referensi opsional berisi tipe, ID dan baris. Pelaku, gudang, dan produk harus aktif pada posting baru. Hasil berisi pergerakan yang tersimpan dan flag `replayed`.

Panggilan memakai transaksi caller untuk menulis saldo dan movement. Caller harus meneruskan kegagalan penulisan agar seluruh transaksi dibatalkan, termasuk perubahan dokumen bisnis. Route HTTP inventaris menyediakan operasi baca. WP-C03 memakai kontrak yang sama dari service penyesuaian dan transfer. Tahap D memakainya dari penerimaan dan pengeluaran. Jalankan seluruh posting dokumen dalam satu transaksi. Untuk transfer, satu baris menghasilkan dua posting dengan kunci arah berbeda.

### Locking dan idempotency

Ambil `lockCatalogStock(tx, organizationId)` sebelum mengunci baris dokumen atau melakukan pembacaan yang digunakan untuk memutuskan mutasi stok. Posting memperoleh lock tersebut karena memakainya juga saat dipanggil tanpa langkah dokumen. Deaktivasi gudang dan produk mengambil lock yang sama. Setelah lock diperoleh, pernyataan berikutnya di `ReadCommitted` memperoleh snapshot baru. Update saldo juga memeriksa nilai dan urutan sebelumnya. Urutan lock untuk integrasi dokumen adalah organisasi, dokumen, lalu saldo dan movement.

Lock berlaku sampai commit atau rollback. Penulisan stok dan perubahan katalog terkait diserialisasi per organisasi. Pembacaan list tetap dapat berjalan. Posting membaca status gudang, produk, pelaku, dan saldo dalam satu query berparameter untuk mempersingkat waktu lock dipegang. Transaksi panjang menambah antrean dan bisa mencapai timeout. Pertahankan transaksi singkat dan teruskan business conflict seperti stok kurang ke caller.

Gunakan kunci stabil maksimal 120 karakter yang unik per organisasi, misalnya `receipt:doc-123:line-1:IN`. Retry dengan kunci dan payload bisnis ekuivalen mengembalikan movement yang sama. Perbandingan mencakup pasangan, arah, nilai decimal, pelaku, dan referensi. Kunci yang sama untuk payload berbeda menghasilkan 409. Unik di database mencegah pencatatan ganda. Caller menentukan kapan seluruh transaksi aman dicoba ulang dengan identitas yang sama.

## Migrasi dan privilege

Migrasi Prisma `20261210000300_inventory_engine` menambahkan tiga tabel, enum, index, constraint, dan RLS. Gunakan [prosedur database development](DATABASE.md) dengan identitas target terverifikasi serta akses admin dan runtime terpisah. Jalankan `npm.cmd run db:migrate:status -w @stockify/api`, `npm.cmd run db:migrate:deploy -w @stockify/api`, lalu periksa status kembali. Pertahankan session pooler dengan `sslmode=verify-full` dan CA lokal.

- RLS membatasi ketiga tabel ke `organization_id = 1`. Role `anon` dan `authenticated` tidak memiliki akses.
- `stockify_runtime` memiliki SELECT dan INSERT pada tiga tabel. UPDATE hanya tersedia untuk kode, nama, alamat, deskripsi, status dan timestamp gudang, serta kuantitas, urutan posting dan timestamp saldo.
- `StockMovement` bersifat append-only untuk runtime. UPDATE, DELETE, TRUNCATE, kepemilikan, serta izin DDL tidak diberikan.
- Verifikasi sesudah migrasi mencakup `pg_policies`, privilege efektif tabel dan kolom, keanggotaan role pemilik, dan uji runtime pada fixture terisolasi.

## Verifikasi di Supabase development

Migrasi diterapkan pada `stockify-erp-dev` melalui `migrate deploy`. Status akhirnya terkini. Pengamatan `pg_locks` mengonfirmasi transaksi yang bersamaan pada penambahan awal, pengurangan, operasi duplikat, serta posting yang bersaing dengan deaktivasi gudang atau produk.

Dalam pengujian, constraint PostgreSQL menolak INSERT movement yang dipaksa invalid dan saldo kembali ke nilai sebelum percobaan. Kegagalan transaksi caller juga membatalkan posting. Rekonsiliasi independen memeriksa enam saldo dan sebelas movement dengan nol selisih. PostgreSQL menolak UPDATE dan DELETE movement dari runtime. Hak TRUNCATE diperiksa melalui privilege efektif.

Smoke test Chrome memakai akun Admin dan Sales serta saldo yang tersimpan di Supabase. Halaman Gudang dan Inventaris memakai pencarian, filter, dan paginasi dari API. Kuantitas saldo terlihat pada viewport 390 px dengan tema gelap. Fixture pengujian dibersihkan dan API serta browser lokal dihentikan.
