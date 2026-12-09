# Aturan bisnis dan alur kerja

## Integritas persediaan dan posting

| Aturan | Alasan | Penegakan konseptual |
| --- | --- | --- |
| Saldo unik per produk dan gudang serta selalu nonnegatif | Stok dapat diverifikasi per lokasi, termasuk saat dua permintaan memakai saldo yang sama. | Gunakan constraint unik pasangan produk–gudang dan constraint saldo nonnegatif. Dalam transaksi posting, lakukan decrement atomik dengan kondisi saldo mencukupi dan pastikan baris yang diharapkan terpengaruh. Pembacaan sebelum transaksi hanya dapat membantu antarmuka. Penambahan memakai update atomik atau upsert yang menjaga keunikan saldo. |
| Setiap perubahan saldo menghasilkan pergerakan | Rekonsiliasi dan penelusuran perubahan memerlukan sumber yang dapat diverifikasi. | Mutasi saldo dan pergerakan bertanda ditulis bersama. Saldo awal nol dan stok awal yang dimasukkan memakai penyesuaian tercatat. Rekonsiliasi saldo dengan jumlah delta per produk dan gudang. |
| Transfer memindahkan jumlah yang sama antargudang | Kegagalan di satu sisi tidak boleh menghilangkan atau menggandakan stok. | Validasi gudang berbeda dan kuantitas positif. Terapkan pengurangan, penambahan, dan dua pergerakan per detail dalam satu transaksi. Akses baris saldo dalam urutan produk–gudang yang konsisten untuk operasi multi-baris. |
| Penyesuaian wajib memiliki alasan | Perubahan stok di luar pemenuhan atau transfer harus dapat dijelaskan. | Wajibkan alasan yang bermakna dan delta yang sah. Simpan alasan pada dokumen serta aktor, target, dan waktu pada audit. Pengurangan tetap mengikuti guard saldo. |
| Pesanan tidak mengubah stok | Pesanan mencatat komitmen. Pergerakan fisik dicatat saat pemenuhan berhasil. | Konfirmasi purchase order atau sales order hanya mengubah status pesanan. Hanya posting receipt menambah stok dan hanya posting issue mengurangi stok untuk pemenuhan. |
| Posting atomik dan dapat dipanggil ulang dengan aman | Kegagalan atau retry tidak boleh memengaruhi stok dua kali. | Posting menggunakan identitas draf yang stabil. Dalam transaksi, kunci header atau klaim transisi status secara kondisional agar tepat satu pemanggil bisa mem-posting. Perubahan status, saldo, pergerakan, dan audit sukses di-commit bersama. Gunakan keunikan pergerakan per detail sumber dan arah. Permintaan ulang pada dokumen terposting mengembalikan hasil yang sama tanpa mutasi. |
| Pemenuhan patuh pada pesanan saat diproses bersamaan | Dua draf berbeda bisa mencoba memenuhi baris pesanan yang sama. | Serialisasi posting receipt atau issue untuk pesanan yang sama dengan penguncian header pesanan dalam transaksi. Validasi produk dan detail pesanan, status, serta total kuantitas terposting terhadap kuantitas pesanan. Terapkan batas jumlah posting yang ditetapkan setelah keputusan partial fulfillment. |
| Histori posting dipertahankan | Saldo, audit, dan ringkasan harus dapat direkonstruksi dari fakta historis. | Backend melarang edit dan hapus atas dokumen serta pergerakan terposting. Pesanan yang sudah dikonfirmasi dibekukan dan hanya dapat dibatalkan sebelum pemenuhan terposting. Koreksi stok yang diizinkan memakai dokumen baru beralasan dengan referensi sumber dan audit, serta guard saldo yang sama. Perlakuan koreksi receipt atau issue dan dampak laporannya diputuskan di WP-D01, WP-D02, dan WP-E01. |

Kesalahan validasi, stok tidak cukup, atau kegagalan penulisan membatalkan seluruh transaksi posting. Jika transaksi gagal karena konflik sementara, retry mengulang seluruh transaksi dengan identitas dokumen yang sama dan menjalankan validasi ulang. Pesanan dan dokumen yang batal tetap tercatat beserta aktor serta waktu.

## Alur kerja

| Alur | Langkah dan peran | Titik mutasi, kegagalan, dan histori |
| --- | --- | --- |
| Pembelian | Purchasing memilih supplier dan produk, membuat pesanan, lalu mengonfirmasi. Warehouse membuat receipt dari pesanan tersebut dan meminta posting. | Backend memvalidasi izin, referensi, gudang, dan sisa pemenuhan. Commit mencatat penambahan saldo, pergerakan masuk, hasil pemenuhan, dan audit. Kegagalan membatalkan semuanya. Identitas receipt dan batas pemenuhan mencegah pencatatan ulang. Pesanan terkonfirmasi dan receipt terposting dipertahankan. |
| Penjualan | Sales memilih pelanggan dan produk, membuat pesanan, lalu mengonfirmasi. Warehouse membuat issue dan meminta posting. | Backend memvalidasi izin, referensi, gudang, dan sisa pemenuhan. Guard saldo dalam transaksi memastikan stok cukup. Commit mencatat pengurangan saldo, pergerakan keluar, hasil pemenuhan, dan audit. Kegagalan membatalkan semuanya. Identitas issue dan batas pemenuhan mencegah pencatatan ulang. Pesanan terkonfirmasi dan issue terposting dipertahankan. |
| Transfer | Warehouse memilih gudang asal dan tujuan, memasukkan produk dan kuantitas, lalu meminta posting transfer. | Backend memvalidasi izin, gudang, kuantitas, dan saldo asal. Commit mencatat pengurangan, penambahan, pergerakan di kedua gudang, dan audit. Salah satu langkah gagal berarti kedua saldo tetap seperti sebelum transaksi. Identitas transfer menjaga retry tetap aman. Histori transfer terposting dipertahankan. |
| Penyesuaian | Warehouse membuat draf penyesuaian beralasan dengan produk, gudang, dan kuantitas perubahan, lalu meminta posting. | Backend memvalidasi izin, alasan, delta, dan saldo untuk pengurangan. Commit mencatat saldo, pergerakan, dan audit. Kegagalan membatalkan semuanya. Identitas adjustment menjaga retry tetap aman. Histori penyesuaian terposting dipertahankan. |

Dukungan partial fulfillment belum diputuskan. WP-D01 menetapkan kebijakan penerimaan parsial dan WP-D02 menetapkan kebijakan pengeluaran parsial sebelum implementasi posting masing-masing. Keduanya harus menentukan batas pemenuhan, kardinalitas dokumen terposting, dan transisi status. Pemisahan izin pengelolaan pesanan dan eksekusi gudang mengikuti [matriks akses](PRODUCT_SCOPE.md).

## Integritas finansial

| Aturan | Alasan | Penegakan konseptual |
| --- | --- | --- |
| Detail menyimpan kuantitas dan harga satuan historis | Perubahan harga master tidak mengubah nilai transaksi yang sudah dicatat. | Simpan snapshot harga pada detail pesanan. Detail receipt/issue mempertahankan kuantitas aktual dan harga historis yang berlaku dari detail pesanan. |
| Perhitungan uang memakai aritmetika eksak | Floating-point biner dapat menghasilkan selisih dalam nominal dan agregasi. | Gunakan PostgreSQL `NUMERIC(p,s)`, Prisma Decimal, dan serialisasi nominal sebagai string desimal saat melewati REST. |
| Presisi dan pembulatan disepakati sebelum implementasi | Semua perhitungan dan laporan harus menghasilkan nilai konsisten. | Usulan untuk penerimaan Project Manager adalah presisi 18 dan skala 2 untuk harga satuan, subtotal, dan total IDR. Kalikan kuantitas dengan harga eksak, bulatkan subtotal baris half-up ke dua desimal, lalu jumlahkan subtotal. WP-B02 memvalidasi rentang, skala kuantitas, dan presisi nilai turunan. WP-D01 dan WP-D02 mengunci aturan dengan contoh batas dan menolak nilai di luar rentang. |
| Total dihitung dan divalidasi backend | Payload dari klien dapat salah atau dimanipulasi. | Backend menghitung subtotal dan total dari kuantitas serta harga yang sah. Total klien bukan sumber nilai yang disimpan. |
| Ringkasan bersifat operasional | Pengguna perlu mengetahui basis angka untuk membaca hasil dengan benar. | Laporkan nilai berdasarkan detail pemenuhan terposting dan tanggal posting sesuai filter. Label harus menjelaskan basis agregasi. WP-E01 memfinalisasi metrik serta perlakuan koreksi. |

## Keamanan dan histori

| Aturan | Alasan | Penegakan konseptual |
| --- | --- | --- |
| Backend mewajibkan autentikasi dan otorisasi | Pemeriksaan di antarmuka dapat dilewati. | Gunakan identitas tervalidasi, pemeriksaan izin per operasi, dan deny by default. Admin juga tunduk pada constraint dan aturan posting. |
| Rahasia hanya tersedia bagi komponen yang memerlukannya | Kebocoran kredensial mengancam data operasional. | Kelola rahasia di environment backend. Lindungi log dan konfigurasi. Simpan hanya template aman di Git. Jauhkan kredensial database dan kunci privat dari bundle frontend. |
| Referensi dan histori harus tetap utuh | Penghapusan data master bisa merusak dokumen lama. | Gunakan foreign key dengan pembatasan penghapusan data yang dirujuk. Nonaktifkan atau arsipkan master yang telah dipakai. Pertahankan dokumen lama untuk telusur dan laporan. |
| Perubahan penting memiliki audit | Tanggung jawab dan urutan perubahan perlu ditelusuri. | Catat minimal aktor, tindakan, identitas target, dan timestamp. Cakup perubahan peran dan pengaturan, perubahan master yang bermakna, konfirmasi, pembatalan, posting, serta koreksi. Bentuk payload dari daftar field yang diizinkan agar password, kredensial, dan token tetap di luar audit. |
