# Master data WP-C01

Kelola kategori, satuan dasar, produk, pemasok, dan pelanggan dari **Master data**. Gunakan akun yang telah diprovisi. Siklus gudang dan pembatasan deaktivasi produk setelah WP-C02 dijelaskan di [panduan inventory engine](INVENTORY_ENGINE.md).

## Model dan keamanan

Lima tabel berada di schema `stockify`. ID berupa UUID dan setiap baris memiliki FK ke Organization. FK komposit `(organization_id, category_id)` dan `(organization_id, unit_id)` memastikan produk merujuk ke kategori dan satuan milik organisasinya. Setiap produk memiliki tepat satu satuan dasar. Semua relasi memakai aksi RESTRICT, dan deaktivasi mempertahankan histori referensi.

Migrasi `20261210000200_master_data` menambah tabel, FK, indeks, CHECK, dan policy tanpa mengubah Organization, User, atau Session. Terapkan dengan workflow [Prisma Migrate](DATABASE.md). RLS aktif pada kelima tabel. `anon` dan `authenticated` tidak memiliki akses bisnis. `stockify_runtime` memiliki SELECT dan INSERT serta UPDATE kolom yang dapat diedit. Identitas baris, organisasi, dan timestamp pembuatan tidak dapat ditulis ulang oleh runtime. Runtime juga tidak memiliki DELETE, TRUNCATE, atau DDL pada schema tersebut. Akses bisnis berjalan melalui API.

## Kontrak API

Kelima resource `categories`, `units`, `products`, `suppliers`, dan `customers` memiliki `GET /api/{resource}`, `POST /api/{resource}`, `GET /api/{resource}/:id`, dan `PATCH /api/{resource}/:id`. POST mengembalikan HTTP 201 dengan `{ item }`. Detail dan PATCH memakai `{ item }`. Aktifkan atau nonaktifkan baris melalui PATCH `{"isActive":true}` atau `{"isActive":false}`. Tidak ada endpoint DELETE.

- Daftar menerima `page` mulai dari 1, `pageSize` 1–100 dengan default 20, `search` untuk substring literal kode/SKU atau nama, dan `status=all|active|inactive`. Daftar produk juga menerima `categoryId`. Urutan berdasarkan kode/SKU lalu ID. Payload `{ items, total, page, pageSize }` memakai snapshot yang sama untuk isi halaman dan hitungan total.
- Backend menurunkan scope organisasi dari sesi aktif dan menolak field input di luar allowlist. Input tidak valid memberi 400, ketiadaan sesi 401, kekurangan izin 403, data di luar scope atau tidak ditemukan 404, dan duplikat atau konflik referensi 409.
- Kode dan SKU di-trim dan disimpan dalam huruf besar. Karakter tersimpan terbatas pada huruf ASCII, angka, titik, garis bawah, dan tanda hubung. Database menegakkan keunikan per organisasi dan normalisasi. Field teks opsional boleh dikosongkan dengan `null`.
- `purchasePrice` dan `sellingPrice` memakai `NUMERIC(18,2)`. `minimumStock` memakai `NUMERIC(18,3)`. Kirim string desimal nonnegatif dengan pemisah titik. Backend menolak angka JSON, notasi eksponensial, dan pecahan yang melampaui skala. Respons memakai string dengan skala tetap. Frontend memformat IDR dari digit string.
- Harga beli dan jual adalah nilai referensi. Minimum stok adalah ambang batas. Kuantitas persediaan dan biaya historis berada di luar WP-C01.

## Izin dan invariants

| Role | Kategori, satuan, produk | Pemasok | Pelanggan |
| --- | --- | --- | --- |
| Admin | Baca dan kelola | Baca dan kelola | Baca dan kelola |
| Warehouse | Baca dan kelola | — | — |
| Purchasing | Baca | Baca dan kelola | — |
| Sales | Baca tanpa harga beli | — | Baca dan kelola |
| Manager | Baca | — | — |

Proyeksi Prisma dan serializer sama-sama mengecualikan harga beli dari daftar dan detail Sales. Role read-only tidak mendapat tindakan edit di UI. Session, CSRF, dan wajib ganti password tetap ditegakkan backend.

Mutasi kategori, satuan, dan produk mengambil advisory lock transaksi berdasarkan Organization pada isolasi `ReadCommitted`. Setelah memperoleh lock, backend membaca keadaan terbaru, memvalidasi referensi aktif, dan menulis dalam transaksi yang sama. Deaktivasi kategori atau satuan ditolak bila masih digunakan produk aktif. Produk nonaktif dapat mempertahankan referensi historis, dan reaktivasi memerlukan kedua referensi aktif. Semua jalur tulis katalog berikutnya harus memakai lock yang sama.

## Hasil verifikasi

Migrasi diterapkan pada `stockify-erp-dev` melalui session pooler Tokyo dengan TLS `verify-full`. Status Prisma akhir up to date. Query PostgreSQL mengonfirmasi persistensi pada lima tabel, Organization existing, dan 15 pemeriksaan privilege untuk tiga role database.

API aktual memverifikasi siklus buat, baca, edit, nonaktifkan, dan aktifkan untuk kelima entitas. Dua skenario konkurensi menguji deaktivasi kategori atau satuan bersamaan dengan pembuatan produk aktif. Masing-masing menolak tepat satu operasi dengan HTTP 409 dan query akhir tidak menemukan produk aktif dengan referensi nonaktif.

Typecheck, lint, production build, serta 49 tes otomatis lulus. Chrome memverifikasi akun Admin dan Sales, pilihan kategori dan satuan aktual, create/edit, deaktivasi/reaktivasi, pencarian, filter, pagination, akses langsung yang ditolak, viewport 390 px, serta tema gelap. Layanan lokal dihentikan. Cleanup menghapus 18 baris master uji, lima akun uji, dan sesi terkait.
