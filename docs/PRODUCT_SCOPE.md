# Ruang lingkup produk

Stockify ERP mendemonstrasikan pengembangan fullstack melalui alur kerja distributor barang yang terdokumentasi, kendali stok lintas gudang, dan riwayat transaksi yang dapat ditelusuri. MVP melayani satu organisasi dengan beberapa pengguna terautentikasi. Antarmuka berbahasa Indonesia dan nilai transaksi memakai IDR.

## Modul MVP

| Modul | Tujuan | Tindakan pengguna | Hasil | Batas dan dependensi |
| --- | --- | --- | --- | --- |
| Autentikasi dan RBAC | Mengendalikan akses | Masuk, keluar, kelola pengguna, tetapkan peran | Identitas dan izin backend dapat diterapkan pada setiap operasi | Pengguna aktif dan peran yang sah diperlukan. Desain autentikasi ditetapkan di WP-B03. |
| Dashboard | Memantau operasi | Lihat indikator persediaan dan transaksi, filter periode atau gudang | Manager melihat kondisi operasional sesuai filter | Indikator mengikuti izin dan sumber data transaksi yang relevan. |
| Produk, kategori, dan unit | Menstandarkan katalog | Buat, lihat, ubah, dan nonaktifkan data katalog | Transaksi memakai referensi katalog yang konsisten | Data yang sudah direferensikan dipertahankan. |
| Supplier dan pelanggan | Menyediakan referensi mitra | Kelola supplier untuk pembelian dan pelanggan untuk penjualan | Dokumen terhubung dengan mitra yang sah | Mitra nonaktif hanya tersedia pada histori. |
| Gudang dan persediaan | Menjaga stok per lokasi | Kelola data gudang, lihat saldo dan pergerakan, posting transfer dan penyesuaian | Saldo dan pergerakan dapat direkonsiliasi per produk dan gudang | Posting harus atomik. Penyesuaian wajib beralasan. |
| Pembelian | Memesan dan menerima barang | Buat, ubah, dan konfirmasi pesanan pembelian. Buat dan posting penerimaan. | Penerimaan yang berhasil menambah stok dan tercatat pada pesanan | Membutuhkan supplier, produk, gudang, dan pesanan terkonfirmasi. |
| Penjualan | Memesan dan mengeluarkan barang | Buat, ubah, dan konfirmasi pesanan penjualan. Buat dan posting pengeluaran. | Pengeluaran yang berhasil mengurangi stok dan tercatat pada pesanan | Membutuhkan pelanggan, produk, gudang, pesanan terkonfirmasi, dan stok yang cukup saat posting. |
| Ringkasan keuangan operasional, laporan, dan CSV | Menelaah nilai operasi | Filter data, baca ringkasan, ekspor CSV | Nilai pembelian dan penjualan yang terkait posting dapat ditelusuri ke detail historis | Mengikuti definisi periode dan basis angka di WP-E01 serta izin laporan. |
| Audit dan pengaturan dasar | Menelusuri tindakan dan mengelola konfigurasi | Lihat audit, ubah pengaturan yang didukung | Aktivitas dan perubahan konfigurasi yang relevan tercatat | Audit mengecualikan rahasia dan pengaturan mengikuti izin administratif. |

## Di luar MVP

Akuntansi penuh dan buku besar, penggajian, perpajakan, manufaktur, multi-tenancy, payment gateway, integrasi marketplace, aplikasi seluler native, serta peramalan AI.

## Peran dan izin

Usulan berikut memerlukan penerimaan Project Manager. R = baca, C = buat, U = ubah (termasuk menonaktifkan master jika diizinkan), E = eksekusi operasi yang disebutkan, A = administrasi. Setiap sel kosong izin ditandai `—`. Backend menerapkan least privilege dan deny by default terhadap segala operasi yang belum diberi izin.

| Sumber daya | Admin | Warehouse | Purchasing | Sales | Manager |
| --- | --- | --- | --- | --- | --- |
| Pengguna dan penetapan peran | R/C/U/A | — | — | — | — |
| Pengaturan dasar | R/U/A | — | — | — | — |
| Produk, kategori, dan satuan | R/C/U | R/C/U | R | R (tanpa harga beli) | R |
| Gudang (WP-C02) | R/C/U | R/C/U | R | R | R |
| Supplier | R/C/U | — | R/C/U | — | — |
| Pelanggan | R/C/U | — | — | R/C/U | — |
| Pesanan pembelian | R/C/U/E (konfirmasi atau batalkan) | R (referensi penerimaan, tanpa nominal) | R/C/U/E (konfirmasi atau batalkan) | — | R |
| Pesanan penjualan | R/C/U/E (konfirmasi atau batalkan) | R (referensi pengeluaran, tanpa nominal) | — | R/C/U/E (konfirmasi atau batalkan) | R |
| Saldo stok | R | R | R | R | R |
| Pergerakan stok | R | R | — | — | R |
| Penerimaan barang | R/C/U/E (posting dan pembatalan draf) | R/C/U/E (posting dan pembatalan draf, tanpa nominal) | R | — | R |
| Pengeluaran barang | R/C/U/E (posting dan pembatalan draf) | R/C/U/E (posting dan pembatalan draf, tanpa nominal) | — | R (terkait penjualan) | R |
| Stok awal, transfer, dan penyesuaian | R/C/U/E (posting dan pembatalan draf) | R/C/U/E (posting dan pembatalan draf) | — | — | R |
| Ringkasan keuangan operasional | R (gabungan) | — | R (pembelian) | R (penjualan) | R (gabungan) |
| Dashboard, laporan, dan CSV | — | — | — | — | R/E (ekspor) |
| Audit | — | — | — | — | R |

Operasi U pada dokumen transaksi hanya berlaku pada draf. A mencakup administrasi akun, peran tetap, dan pengaturan yang diizinkan. Seluruh peran harus mematuhi aturan stok dan histori, termasuk Admin. Izin posting gudang berdiri sendiri dari izin pengelolaan pesanan. Pembacaan referensi oleh Warehouse dibatasi pada data yang diperlukan untuk posting. Baseline menggunakan peran tetap tanpa editor izin dinamis. Aturan status dan histori dijelaskan di [aturan bisnis](BUSINESS_RULES.md).
