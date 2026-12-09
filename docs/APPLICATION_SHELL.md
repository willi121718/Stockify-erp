# Application shell

WP-B04 memakai React Router serta sesi dan API client yang sudah ada. Shell tampil setelah identitas diterima. Akun dengan password sementara tetap masuk ke alur ganti password dengan opsi keluar.

- Sidebar desktop dapat diringkas. Drawer seluler memakai dialog native, dapat ditutup dari tombol, Escape, atau pemilihan tautan. Header mengikuti rute dan menyediakan menu akun.
- Dashboard menampilkan nama serta role dari sesi, nama organisasi dari `GET /api/auth/me`, dan status dari `/api/health` serta `/api/ready`. Profil menampilkan data sesi dan akses ganti password. Pengelolaan pengguna memakai endpoint admin yang sudah ada.
- Navigasi mengikuti [matriks MVP](PRODUCT_SCOPE.md). Dashboard dasar berisi informasi ruang kerja untuk semua pengguna aktif. Dashboard bisnis dan laporan tetap ruang lingkup Manager. Menu yang belum diterapkan dinonaktifkan dengan label **Segera hadir**. Navigasi UI membantu pengguna menemukan fitur, sementara izin API tetap ditegakkan di backend.
- Tema Terang, Gelap, dan Sistem memakai token semantik indigo/slate. Preferensi tema dan sidebar disimpan di localStorage. Sesi tetap memakai cookie HttpOnly.
- Komponen bersama mencakup page header, status dengan retry, dan halaman forbidden serta not-found. Form dan daftar pengguna memakai token tema yang sama serta empty state.

Jalankan `npm.cmd run dev` dari root setelah environment tersedia. Pengguna masuk dengan akun yang sudah diberikan admin. Owner dapat membuat admin pertama mengikuti [prosedur bootstrap lokal](AUTHENTICATION.md).

Typecheck, lint, production build, dan 41 tes telah diverifikasi. Tes navigasi mencakup kelima role. Pada browser, pemeriksaan status menggunakan respons Supabase development aktual. Simulasi gangguan jaringan dilakukan dengan memblokir request status di browser dan memeriksa pemulihan lewat tombol coba lagi.
