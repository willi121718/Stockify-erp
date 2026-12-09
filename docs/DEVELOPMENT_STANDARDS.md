# Standar pengembangan

## Cara kerja

- Jadikan `karpathy-guidelines` standar utama. Nyatakan asumsi dan kriteria keberhasilan, pilih solusi yang paling sederhana, batasi diff pada kebutuhan, dan buktikan hasil.
- Terapkan Hybrid Caveman. Prompt rutin implementasi, debugging, dan testing boleh memakai `$caveman`. Arsitektur, tinjauan keamanan, keputusan teknis besar, dan hasil akhir memakai mode normal.
- Terapkan implementation-first dan release-first. Pada work package implementasi, selesaikan irisan fungsi yang dapat dijalankan, verifikasi lewat jalur pengguna normal, dan siapkan bukti rilis sesuai tahap. Pada WP-A01, hasil yang diverifikasi adalah dokumentasi dan checkpoint lokal.
- Kerjakan tiap work package sebagai satu rangkaian. Project Management menetapkan prioritas, menerima hasil, dan memutuskan perubahan scope. Development mengimplementasikan serta mencatat bukti teknis. Learning Journal mencatat pembelajaran di luar deliverable dan rekam keputusan proyek.
- Gunakan Docker hanya jika kebutuhan work package membenarkan penggunaannya. WP-A01 melarang Docker.

## Implementasi dan verifikasi

- Pertahankan type safety TypeScript. Perlakukan data HTTP sebagai input yang belum tepercaya dan validasi tipe, bentuk, dan batasnya di backend.
- Gunakan respons REST dan pemetaan error konsisten. Pilih status HTTP sesuai hasil dan berikan pesan yang dapat ditindaklanjuti tanpa membuka detail internal. Backend mengautentikasi serta mengotorisasi operasi sebelum mengakses data bisnis.
- Simpan rahasia dalam variabel lingkungan yang dikelola sesuai lingkungan. Template berisi nama variabel dan placeholder aman. Jauhkan rahasia dari frontend, Git, log, dan audit.
- Gunakan transaksi database untuk operasi yang harus berhasil bersama. Pastikan kendala dan strategi tulis aman saat eksekusi paralel dan permintaan diulang, mengikuti [aturan bisnis](BUSINESS_RULES.md).
- Jalankan pemeriksaan terarah sesuai risiko perubahan, lalu pengujian integrasi yang sesuai. Uji jalur normal, akses ditolak, dan kegagalan yang relevan. Uji rollback, permintaan duplikat, dan konkurensi saat menyentuh posting atau stok.
- Laporkan perintah dan hasil aktual beserta batas pengujian. Ulangi pemeriksaan bila perubahan atau bukti baru membenarkannya. Jalankan build, lint, dan pengujian aplikasi setelah tersedia dasar proyek untuk menjalankannya.
- Buat checkpoint Git lokal yang mewakili satu perubahan koheren. Periksa status awal dan akhir, stage file terkait saja, tinjau diff yang di-stage dan whitespace, periksa potensi rahasia, lalu catat SHA. Push perlu otorisasi dan dilarang pada WP-A01.

## Definition of Done umum

- Deliverable memenuhi scope dan kriteria spesifik di [roadmap](ROADMAP.md). Keputusan terbuka, asumsi penting, serta batas verifikasi tercatat.
- Alur yang berubah telah diverifikasi melalui jalur normal dengan pemeriksaan keamanan dan integritas yang relevan. Bukti memuat hasil aktual.
- Dokumentasi yang terdampak selaras dengan hasil dan tautannya dapat dibuka. Diff hanya berisi perubahan yang terkait.
- Checkpoint tercatat jika diminta dan dapat dibuat. Laporan menyebut blocker yang tersisa dan status penerimaan Project Manager.
