# Dashboard dan laporan operasional

Dashboard memakai sesi yang sama dengan modul Stockify ERP. API mengambil organisasi dari sesi dan mewarisi aturan perubahan password sementara. Seluruh laporan bersifat read-only. WP-E02 memakai skema yang sudah terpasang.

## Dashboard

| Peran | Angka, grafik, dan daftar |
| --- | --- |
| Admin dan Manager | Produk aktif, produk stok rendah, PO/SO terbuka, aktivitas pembelian dan penjualan, dua grafik dan dokumen terbaru dari kedua sisi |
| Warehouse | Gudang dan produk aktif, produk stok rendah, draf penyesuaian/transfer/penerimaan/pengeluaran, mutasi dan dokumen operasional |
| Purchasing | PO terbuka, nilai PO terkonfirmasi, nilai diterima, sisa komitmen, grafik penerimaan, dokumen pembelian, dan saldo tersedia |
| Sales | SO terbuka, nilai SO terkonfirmasi, nilai dikeluarkan, sisa komitmen, grafik pengeluaran, dokumen penjualan, dan saldo tersedia |

PO terbuka mencakup `CONFIRMED` dan `PARTIALLY_RECEIVED`. SO terbuka mencakup `CONFIRMED` dan `PARTIALLY_FULFILLED`. Dokumen terbaru diurutkan berdasarkan waktu pembuatan, dengan pratinjau maksimum tiga per jenis dan sepuluh gabungan. Pratinjau saldo, mutasi dan stok rendah masing-masing memuat sampai lima baris. Nilai pesanan memakai waktu konfirmasi. Sisa komitmen menggunakan kondisi saat snapshot operasional keuangan. [Definisi nilai WP-E01](FINANCIAL_SUMMARY.md)

`GET /api/dashboard` mengembalikan metrik dan bagian yang diizinkan. Peran keuangan dapat mengirim pasangan `startDate` dan `endDate` dalam format `YYYY-MM-DD` serta `scope` sesuai izin WP-E01. Periode default adalah bulan berjalan pada zona waktu organisasi `Asia/Jakarta`. Tanggal akhir inklusif. Rentang maksimum 366 hari. Keranjang grafik harian berlaku sampai 92 hari, lalu bulanan. PostgreSQL mengisi keranjang kosong dengan nol.

Grafik memakai perbedaan pembulatan kumulatif untuk setiap baris pesanan berdasarkan urutan posting movement. SQL mengalokasikan seluruh riwayat yang relevan, termasuk pemenuhan sebelum periode, kemudian menyaring berdasarkan `postedAt`. Nilai grafik dan KPI keuangan dihitung dari snapshot pernyataan SQL yang sama. Metrik stok dan dokumen memakai transaksi `RepeatableRead` tersendiri. Laporan serta CSV yang diminta dalam permintaan berbeda masing-masing mengambil snapshot saat dijalankan.

Nilai uang tetap berupa string desimal dari PostgreSQL. Tinggi batang memakai angka JavaScript. Label dan detail saat batang dipilih diformat dari string asli. Grafik memakai CSS dan dapat difokuskan dengan keyboard.

## Laporan

`GET /api/reports/{dataset}` mengembalikan `items`, `total`, `page`, `pageSize` dan `timezone`. `total` adalah jumlah baris yang cocok dengan filter. Halaman awal 1, ukuran baku 20, dan ukuran maksimum 100. Semua dataset menerima `search`. Pencarian stok memakai SKU atau nama produk. Pencarian dokumen memakai nomor dokumen atau kode/nama mitra, serta referensi kiriman untuk GR/GI. Filter ID memakai UUID. Batas tanggal aktual mengevaluasi hari lokal organisasi dan menerima salah satu atau kedua batas. Pengurutan menyertakan ID sebagai pembeda terakhir.

| Dataset | Filter tambahan | Isi |
| --- | --- | --- |
| `inventory` | `warehouseId`, `productId` | Saldo terkini per produk dan gudang, satuan, status produk |
| `low-stock` | `productId` | Produk aktif, saldo semua gudang, minimum dan kekurangan per satuan |
| `movements` | `warehouseId`, `productId`, `movementType`, `referenceType`, `referenceId`, `startDate`, `endDate` | Waktu dan urutan posting, aktor, sebelum/delta/sesudah, sumber |
| `purchase-orders`, `sales-orders` | `warehouseId`, `partyId`, `status`, `startDate`, `endDate` berdasarkan tanggal pesanan | Mitra, gudang, tanggal pesanan dan konfirmasi, status, baris terpenuhi, total sesuai izin |
| `goods-receipts`, `goods-issues` | `warehouseId`, `partyId`, `orderId`, `status`, `startDate`, `endDate` berdasarkan waktu posting | Pesanan induk, tanggal posting, kuantitas per SKU dan satuan, alokasi terposting sesuai izin |

Saldo low-stock dijumlahkan per produk di semua gudang. Produk aktif tanpa baris saldo dianggap nol. Alert muncul jika saldo kurang dari minimum, dengan kekurangan sebesar minimum dikurangi saldo. Produk dengan saldo tepat minimum dan saldo nol dengan minimum nol tidak mendapat alert. Filter gudang berlaku pada laporan saldo dan mutasi. Kuantitas dari SKU atau satuan berbeda tidak dijumlahkan menjadi satu KPI.

Admin, Manager dan Warehouse dapat membaca tujuh dataset. Purchasing membaca stok, stok rendah, PO dan GR. Sales membaca stok, stok rendah, SO dan GI. Warehouse memperoleh proyeksi operasional termasuk dokumen pembelian/penjualan. API dan CSV Warehouse menghilangkan seluruh kolom nominal. GR/GI draf dan dibatalkan dapat terlihat pada daftar operasional, dengan nilai alokasi kosong ketika kolom keuangan diizinkan. Tautan mutasi mengarah ke dokumen operasional dengan otorisasi modul yang sudah berlaku.

## CSV

`GET /api/reports/{dataset}/export` memakai filter dan otorisasi yang sama. `page` dan `pageSize` tetap divalidasi bila dikirim. Ekspor mengambil semua hasil yang cocok sampai 5.000 baris. Hasil di atas batas ditolak dengan HTTP 422 dan petunjuk mempersempit filter. Nama berkas `stockify-{dataset}.csv`. Server mengirim lampiran langsung. Tanggal dan waktu bertanda `_utc` menggunakan ISO 8601.

| Dataset | Kolom utama |
| --- | --- |
| Saldo | SKU, produk, satuan, kode/nama gudang, saldo, status produk |
| Stok rendah | SKU, produk, satuan, saldo, minimum, kekurangan |
| Mutasi | Waktu posting, SKU, produk, satuan, gudang, arah, urutan, saldo sebelum, perubahan, saldo sesudah, aktor, tipe/ID/baris sumber |
| PO/SO | Nomor, status, kode/nama mitra, gudang, tanggal pesanan, waktu konfirmasi, baris lengkap, jumlah baris, total pesanan jika diizinkan |
| GR/GI | Nomor, status, kode/nama mitra, gudang, nomor pesanan, waktu posting, waktu pembuatan, referensi, rincian SKU/kuantitas/satuan, alokasi jika diizinkan |

CSV memakai UTF-8 dengan BOM, pemisah koma, terminator CRLF dan kutip ganda untuk teks. Serializer menambahkan apostrof pada teks yang dapat dibaca sebagai formula, termasuk awalan spasi dan karakter kontrol atau format. Kolom desimal tervalidasi mempertahankan digit asli dan tanda negatif pada delta stok. Impor kolom besar sebagai teks bila aplikasi spreadsheet membatasi presisi angka.

## Integrasi tahap berikutnya

Tahap F dapat memakai ID dokumen sumber, aktor, dan waktu posting untuk audit serta penelusuran transaksi. Tahap G dapat memakai skenario lintas peran, rekonsiliasi grafik, pemeriksaan CSV, dan verifikasi responsif sebagai bagian dari uji penerimaan. Persetujuan tahap tetap mengikuti checkpoint Project Manager.

## Verifikasi development

- Supabase `stockify-erp-dev` terverifikasi sebagai database development. Koneksi admin dan runtime memakai TLS `verify-full`. `GET /api/health` dan `GET /api/ready` mengembalikan HTTP 200.
- Fixture saldo menghasilkan 1,000 + 2,000 di dua gudang, saldo organisasi 3,000, minimum 5,000 dan kekurangan 2,000. Produk tanpa saldo menghasilkan nol. Produk tepat minimum, produk nonaktif, dan produk tanpa saldo dengan minimum nol tersaring.
- Rekonsiliasi independen berdasarkan baris PostgreSQL membuktikan alokasi Rp 0,01, Rp 0,00, Rp 0,01 dan Rp 0,01 untuk masing-masing rangkaian GR/GI. Filter 1 Juni Asia/Jakarta menghasilkan Rp 0,01 per sisi, setara dengan Ringkasan Keuangan dan total alokasi dokumen dalam periode. Bucket bulanan memberi delta Rp 0,01 pada Mei dan Rp 0,02 pada Juni per sisi.
- Uji terarah tambahan membuktikan saldo di atas minimum, bucket periode kosong bernilai nol, daftar terbaru terurut, dan GR/GI parsial teralokasi Rp 0,02 per sisi. Parameter organisasi dari URL ditolak pada dashboard, laporan, dan ekspor.
- Empat mutasi keluar terhubung ke GI. Aktor terbatas pada ID dan nama. Saldo sebelum ditambah delta sama dengan saldo sesudah.
- Lima peran diperiksa pada tujuh dataset JSON dan CSV. Permintaan tanpa sesi ditolak dengan 401 dan akses lintas peran dengan 403. Warehouse tidak menerima nominal. Ekspor mempertahankan scope filter lintas halaman, Unicode, kutip, newline dan desimal negatif. Uji batas 5.000/5.001 dilakukan secara otomatis pada pemeriksaan batas ekspor.
- Chrome 158.0.8127.108 memeriksa dashboard Admin, Warehouse dan Sales, grafik aktual, filter saldo/stok rendah/pembelian/penjualan, serta hasil unduhan CSV. Rute laporan yang tidak diizinkan menampilkan penolakan. Uji tema gelap 390 px mencatat lebar halaman dan area utama 390 px. Screenshot disimpan di direktori lokal yang diabaikan Git.
- Typecheck, lint, 86 tes otomatis dengan satu worker, dan production build lulus. Setelah cleanup fixture, residual nol dan fingerprint 23 tabel sama dengan baseline. Checkpoint migrasi tetap `20261210000600_sales`.

## Jurnal Belajar Bagian 3

- Dashboard per peran mengikuti proyeksi API. Pengujian lintas peran memeriksa otorisasi API, struktur JSON, dan kolom CSV.
- Agregasi SQL menghitung saldo per produk dan gudang dengan desimal eksak. Join pada katalog memungkinkan produk tanpa saldo tetap dievaluasi.
- Grafik CSS memakai bucket kalender lokal. Alokasi berdasarkan urutan posting dan selisih pembulatan kumulatif menjaga jumlah bucket setara dengan ringkasan keuangan.
- Pagination dan ekspor berbagi filter, organisasi dan pengurutan. Pagination membatasi halaman yang diminta. Ekspor memeriksa jumlah seluruh hasil sebelum mengambil baris.
- Serializer menangani kutip, koma, baris baru, Unicode dan formula berawalan karakter tersembunyi. Kolom angka mempertahankan digit serta tanda negatif.
- Nilai otoritatif dan label tetap desimal eksak. Batas presisi angka JavaScript berlaku pada tinggi batang. Aplikasi spreadsheet punya aturan presisi sendiri saat menafsirkan sel.
