# Ringkasan Keuangan

Halaman **Ringkasan Keuangan** menampilkan nilai transaksi operasional dalam IDR. Bagian **Aktivitas periode** mengikuti tanggal yang dipilih. Bagian **Sisa pesanan saat ini** berlaku untuk seluruh pesanan terbuka dan mencantumkan waktu snapshot.

## Metrik dan sumber

| Metrik | Dasar nilai | Waktu atau status |
| --- | --- | --- |
| Nilai pesanan pembelian | Jumlah `purchase_order.total_amount` tersimpan | `confirmed_at` dalam periode, status `CONFIRMED`, `PARTIALLY_RECEIVED`, `RECEIVED` |
| Nilai penerimaan barang | Alokasi baris GR berdasarkan `received_quantity` dan `purchase_order_item.unit_price` historis | Hanya GR `POSTED`, `posted_at` dalam periode |
| Sisa nilai pesanan pembelian | Subtotal tersimpan per baris dikurangi seluruh alokasi penerimaan terposting | Snapshot semua PO `CONFIRMED` dan `PARTIALLY_RECEIVED` |
| Nilai pesanan penjualan | Jumlah `sales_order.total_amount` tersimpan | `confirmed_at` dalam periode, status `CONFIRMED`, `PARTIALLY_FULFILLED`, `FULFILLED` |
| Nilai pengeluaran barang | Alokasi baris GI berdasarkan `issued_quantity` dan `sales_order_item.unit_price` historis | Hanya GI `POSTED`, `posted_at` dalam periode |
| Sisa nilai pesanan penjualan | Subtotal tersimpan per baris dikurangi seluruh alokasi pengeluaran terposting | Snapshot semua SO `CONFIRMED` dan `PARTIALLY_FULFILLED` |

Pesanan dan pemenuhan draf atau batal dikecualikan. Periode lampau mengikuti status dokumen yang valid saat ringkasan dibaca. Pemenuhan selesai mengalokasikan tepat sebesar subtotal tersimpan. Saldo awal, transfer, dan penyesuaian persediaan tidak menjadi aktivitas moneter pembelian atau penjualan.

## Alokasi nilai kumulatif

Untuk setiap baris pemenuhan, PostgreSQL mengurangi nilai setelah posting yang telah dibulatkan dengan nilai sebelum posting yang telah dibulatkan.

```text
roundHalfUp(kuantitas kumulatif setelah × harga satuan historis, 2)
− roundHalfUp(kuantitas kumulatif sebelum × harga satuan historis, 2)
```

Kuantitas dan harga diolah dengan PostgreSQL `NUMERIC`. Baris GR/GI ditelusuri ke baris pesanan dengan organisasi, identitas pesanan, dan produk. Movement dicocokkan melalui identitas operasi dan referensi dokumen/baris, lalu diurutkan berdasarkan posting sequence per produk dan gudang, dengan ID pemenuhan sebagai tie-breaker. Filter tanggal baru diterapkan pada nilai individual setelah riwayat sebelumnya diperhitungkan.

Contoh pada harga `5.00` dengan kuantitas bertahap `0.001 + 0.001 + 0.002 + 0.001`. Nilai kumulatif menjadi `0.01`, `0.01`, `0.02`, `0.03`. Empat alokasi menjadi `0.01`, `0.00`, `0.01`, `0.01`. Jumlah hasilnya `0.03`, sama dengan subtotal dari kuantitas penuh `0.005`. Alokasi dan harga nol valid.

Satu pernyataan SQL memakai satu snapshot MVCC untuk kedua sisi, periode, dan agregat sisa. Query mengumpulkan histori hanya untuk baris yang memengaruhi aktivitas periode atau sisa terbuka. Pembaca tidak mengambil advisory lock stok. Nominal subtotal historis atau jejak yang tidak konsisten menyebabkan HTTP 409 dengan jumlah baris terdampak pada cakupan yang diizinkan. Histori tetap disimpan.

## API dan akses

`GET /api/finance/summary` menerima `startDate` dan `endDate` bersama-sama dalam format `YYYY-MM-DD`. Jika keduanya kosong, periode memakai bulan berjalan menurut jam database pada timezone organisasi. Maksimum 366 hari kalender. Awal hari pertama inklusif dan awal hari setelah tanggal akhir eksklusif, dihitung pada Asia/Jakarta. Urutan terbalik, tanggal invalid, parameter asing, dan ID organisasi kiriman klien ditolak.

Respons memuat `currency`, `timezone`, `scope`, `period {startDate, endDate}`, `snapshotAt` ISO UTC, dan hanya bagian yang diizinkan:

- `purchase {orderValue, receivedValue, outstandingValue, hasActivity}`
- `sales {orderValue, issuedValue, outstandingValue, hasActivity}`

Nominal adalah string desimal dua digit pecahan. `hasActivity` memeriksa keberadaan transaksi dalam periode, termasuk transaksi bernilai nol. Respons memakai `Cache-Control: no-store`.

Admin dan Manager dapat membaca cakupan `combined`, `purchase`, atau `sales`. Purchasing hanya dapat membaca `purchase`. Sales hanya dapat membaca `sales`. Warehouse ditolak. Cakupan bawaan mengikuti role. Sesi tidak sah mendapat HTTP 401. Cakupan tanpa izin dan sesi yang wajib mengganti password mendapat HTTP 403. SQL hanya menjalankan agregasi yang diizinkan dan respons tidak mengandung harga satuan atau biaya internal.

## Batas dan penggunaan berikutnya

Ringkasan mencerminkan nilai operasional transaksi. Pembayaran, arus kas, piutang, utang, valuasi persediaan, dan laba memerlukan data atau kebijakan lanjutan. WP-E02 dapat memakai definisi periode, alokasi historis, dan guard cakupan yang sama untuk laporan. [Pemetaan sumber transaksi](TRANSACTION_INTEGRATION.md)


## Bukti aktual di Supabase development

Periode uji 1 Juni 2001 memakai fixture historis terisolasi. Angka di bawah adalah selisih terhadap baseline sebelum fixture dibuat dan dibandingkan dengan perhitungan independen dalam sen IDR.

| Metrik | Expected | Aktual sebelum posting lanjutan |
| --- | ---: | ---: |
| Pesanan pembelian | 9999999999999999.99 | 9999999999999999.99 |
| Penerimaan barang | 5000000000000000.01 | 5000000000000000.01 |
| Sisa pembelian | 5000000000000012.29 | 5000000000000012.29 |
| Pesanan penjualan | 9999999999999998.99 | 9999999999999998.99 |
| Pengeluaran barang | 4999999999999999.51 | 4999999999999999.51 |
| Sisa penjualan | 5000000000000003.49 | 5000000000000003.49 |

GR dan GI pecahan menghasilkan alokasi 0.01, 0.00, 0.01, dan 0.01 sesuai posting sequence. Harga historis 5.00 tetap dipakai setelah harga master diubah. Subtotal penuh 0.03 cocok dengan total alokasi dan tidak masuk sisa. Baris harga nol terposting dengan nilai 0.00. Empat timestamp fixture berada 1 ms sebelum awal periode, tepat pada awal, 1 ms sebelum akhir eksklusif, dan tepat pada akhir eksklusif. Memilih hari sebelum dan sesudah periode menunjukkan batas yang konsisten. Periode 31 Mei sampai 2 Juni menghasilkan total pesanan pembelian 10000000000000012.32 dan penjualan 10000000000000003.02. Tanggal 10 Juni menghasilkan aktivitas nol dengan nilai sisa tetap.

Verifikasi langsung lima role membuktikan HTTP 401/403, cakupan bawaan dan eksplisit, serta proyeksi bidang yang diizinkan. Tanggal invalid atau terbalik, rentang lebih dari 366 hari, dan organizationId kiriman klien ditolak.

Uji konsistensi menahan GR fixture di advisory lock dan membaca ringkasan melalui koneksi runtime lain. Seluruh metrik yang terbaca masih sama seperti sebelum posting. Setelah commit GR 2.000 pada harga 1.23 di luar periode uji, sisa pembelian menjadi 5000000000000009.83, turun 2.46. Lima metrik lain tetap cocok. Penyesuaian stok, transfer, dan stok awal juga terbukti tidak menambah aktivitas moneter.

## Pemeriksaan lokal dan penanganan koneksi

Typecheck, lint, 78 tes otomatis dengan satu Vitest worker (55 API dan 23 web), dan production build lulus. Runner cloud lokal membutuhkan opt-in fixture dan opt-in penyesuaian timestamp. Akun, master, dokumen, serta perubahan confirmedAt dan postedAt dibatasi ke fixture development yang disetujui. Tes otomatis root tidak menjalankan runner cloud.

Gangguan DNS dan timeout session pooler sempat menghambat cleanup putaran Chrome. Resolver HTTPS memberikan alamat alternatif yang kemudian diverifikasi dengan nama host asli, CA, TLS verify-full, dan identitas admin. Resolusi itu hanya berlaku pada proses uji. Cleanup administratif menghapus fixture yang terverifikasi, dan fingerprint 23 tabel baseline kembali cocok. Peringatan deprecation pg tetap tercatat sebagai utang teknis baseline.

## Bukti Chrome

Chrome aktual memakai sesi fixture yang diterbitkan API pada Supabase development. Admin melihat enam metrik, Sales melihat tiga metrik penjualan, dan Warehouse ditolak pada rute langsung. Uji membuka periode beraktivitas dan periode kosong. Nominal nol tetap tampil pada periode kosong, sementara sisa pesanan tetap mengikuti snapshot. Uji juga memeriksa viewport 390 px pada tema gelap dan nominal besar hingga dua digit pecahan.

Fixture Chrome memuat satu PO dan satu SO parsial. Nilai penerimaan dan pengeluaran yang ditampilkan masing-masing 5000000000000000.00 dan 4999999999999999.50. Empat tangkapan layar nyata tersimpan di tmp. Semua fixture telah dibersihkan dan fingerprint 23 tabel kembali cocok. API, Prisma, Vite, dan Chrome uji sudah dihentikan.
