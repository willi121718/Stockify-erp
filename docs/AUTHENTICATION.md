# Autentikasi dan RBAC

WP-B03 menggunakan login email dan password melalui Express. Prisma mengakses PostgreSQL Supabase development dengan koneksi runtime. Browser menerima cookie dan identitas pengguna yang aman. Data API tetap dinonaktifkan.

## Akun dan sesi

- `User` merujuk ke satu Organization. Email di-trim, diubah ke huruf kecil, dan dilindungi constraint normalisasi serta indeks unik. Role berupa enum `ADMIN`, `WAREHOUSE`, `PURCHASING`, `SALES`, atau `MANAGER`.
- Password baru menerima passphrase atau password manager, dengan 15–128 karakter tanpa aturan komposisi. Argon2id memakai 19 MiB, dua iterasi, dan satu lajur. Login melakukan verifikasi Argon2id juga untuk email yang belum terdaftar, dengan respons kredensial gagal yang sama untuk akun nonaktif dan password salah. [Panduan penyimpanan password OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- `Session` menyimpan SHA-256 dari token acak 256 bit, ID pengguna, waktu kedaluwarsa, dan waktu pencabutan. Expiry absolut delapan jam dan diperiksa setiap request. Sesi yang kedaluwarsa atau dicabut menjadi inert. Retensi baris sesi dapat dikelola secara administratif tanpa background worker.
- Logout mencabut sesi saat ini. Perubahan password, reset, perubahan role, atau perubahan status aktif mencabut sesi akun dalam transaksi yang sama. Login menulis sesi setelah mengunci dan membaca ulang akun sehingga perubahan kredensial atau status yang sedang berlangsung tetap dihormati.
- Akun yang dibuat melalui API pengguna dan akun yang direset harus mengganti password terlebih dahulu. Sesi sementara hanya dapat memulihkan identitas, mengganti password, dan keluar. Password sementara ditetapkan oleh admin dan disampaikan lewat saluran aman terpisah.

## API dan izin

| Endpoint | Metode | Izin |
| --- | --- | --- |
| `/api/auth/login` | POST | Origin terdaftar dan kredensial pengguna aktif |
| `/api/auth/me` | GET | Sesi aktif, termasuk sesi yang masih wajib mengganti password |
| `/api/auth/logout` | POST | Origin terdaftar. Sesi pada cookie dicabut jika masih ada |
| `/api/auth/change-password` | POST | Sesi aktif dan verifikasi password saat ini |
| `/api/users` | GET, POST | ADMIN dengan password yang sudah berlaku |
| `/api/users/:id` | PATCH | ADMIN dengan password yang sudah berlaku |
| `/api/users/:id/reset-password` | POST | ADMIN dengan password yang sudah berlaku |

`WAREHOUSE`, `PURCHASING`, `SALES`, dan `MANAGER` dapat mengelola sesi dan password sendiri. Permintaan tanpa sesi yang valid mendapat HTTP 401. Permintaan tanpa izin mendapat HTTP 403. Izin yang belum ditetapkan ditolak. Rincian izin modul mendatang ada di [scope produk](PRODUCT_SCOPE.md).

Perubahan administratif dan bootstrap mengambil advisory lock yang terikat pada transaksi PostgreSQL untuk organisasi singleton. Operasi tulis admin memeriksa sesi dan role pelaku kembali di dalam transaksi. Setelah lock diperoleh, hitung admin aktif dengan isolasi `ReadCommitted` sebelum demosi atau penonaktifan. Transaksi bersamaan tidak dapat sama-sama menghapus admin aktif terakhir. API hanya menerima field yang diizinkan dan tidak menyediakan hard delete akun.

## Cookie, CSRF, dan deployment

Cookie host-only menggunakan `HttpOnly`, `SameSite=Lax`, dan path `/api`. Cookie memakai `Secure` pada origin HTTPS. Production mewajibkan `WEB_ORIGIN` HTTPS. Development memakai `http://localhost:5173` dan `http://localhost:3001` dengan hostname yang sama. Deployment mendatang sebaiknya memakai satu origin melalui reverse proxy atau origin yang tetap same-site. Host frontend perlu meneruskan rute React ke `index.html`.

Setiap metode yang mengubah state pada endpoint auth dan users memerlukan header `Origin` yang sama persis dengan `WEB_ORIGIN`, termasuk login dan logout. CORS mengizinkan kredensial hanya untuk origin tersebut. Frontend menggunakan `credentials: include`. Cookie, password, hash, dan token tidak dimasukkan ke payload publik atau browser storage.

Body JSON dibatasi 16 KiB. Login membatasi 10 percobaan per IP per menit dengan maksimal 2.000 entri per proses. Proxy trust tetap nonaktif. Jika API dipasang di belakang reverse proxy, konfigurasikan hanya hop atau alamat proxy yang benar-benar tepercaya sebelum memakai IP client untuk limit. Reverse proxy harus menimpa header forwarding yang masuk. Limit ini berlaku per proses. [Panduan trust proxy Express](https://expressjs.com/en/5x/guide/behind-proxies/)

## Privilege database dan bootstrap

Migrasi menambah role enum serta tabel `stockify.user` dan `stockify.session`. RLS aktif. `anon` dan `authenticated` tidak memperoleh akses bisnis. `stockify_runtime` hanya menerima SELECT dan INSERT pada tabel auth, UPDATE kolom profil/keamanan yang digunakan, serta UPDATE `revoked_at` pada sesi. WP-F01 memberi runtime izin UPDATE pada nama dan timestamp organisasi. API membatasi pengaturan organisasi untuk Admin dan mencatat perubahan di audit administratif. Role runtime tidak memperoleh izin DELETE, DDL, atau akses riwayat migrasi.

Setelah migrasi diterapkan pada database development yang disetujui, jalankan bootstrap dari root dengan input lokal di PowerShell. `DIRECT_URL` tetap berada di `apps/api/.env`. Script memeriksa Organization ID `1`, membuat admin pertama, dan memperlakukan email admin aktif yang sama sebagai no-op.

Pada bootstrap admin pertama, owner menetapkan password pribadi. Akun ini mulai aktif dengan `must_change_password=false`. Jika bootstrap gagal, exit `2` menunjukkan input tidak valid, `3` konflik akun atau admin aktif, `4` masalah koneksi atau TLS, `5` izin database kurang, dan `6` konfigurasi atau organisasi belum siap. Exit `1` menandai kegagalan lain. Diagnostik menggunakan kode tetap dan menjaga nilai kredensial tetap privat.

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = Read-Host 'Email admin'
$env:BOOTSTRAP_ADMIN_NAME = Read-Host 'Nama admin'
$bootstrapInput = Read-Host 'Password admin (minimal 15 karakter)' -AsSecureString
try {
  $env:BOOTSTRAP_ADMIN_PASSWORD = [Net.NetworkCredential]::new('', $bootstrapInput).Password
  npm.cmd run auth:bootstrap -w @stockify/api
} finally {
  Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD,Env:BOOTSTRAP_ADMIN_EMAIL,Env:BOOTSTRAP_ADMIN_NAME -ErrorAction SilentlyContinue
  $bootstrapInput.Dispose()
}
```

Uji lokal dengan `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test`, dan `npm.cmd run build`. Verifikasi Supabase dan browser memakai identitas development terisolasi dengan password acak. Gunakan [panduan database](DATABASE.md) untuk review, status, dan penerapan migrasi.

## Hasil verifikasi WP-B03

- Migrasi `20261210000100_authentication_rbac` diterapkan ke `stockify-erp-dev` di Tokyo melalui TLS `verify-full`. Migration status up to date. Organisasi demo dan konfigurasinya tetap tersedia.
- Bootstrap membuat admin uji sekali dan mempertahankan akun saat dijalankan ulang. Uji PostgreSQL mengonfirmasi hash Argon2id dan hash token sesi, RLS, serta privilege efektif tiga role database.
- API aktual lulus login, sesi, expiry, logout, ganti dan reset password, serta pencabutan sesi setelah perubahan role dan status. Dua permintaan perubahan admin bersamaan menghasilkan HTTP 200 dan 409 dengan tepat satu admin aktif tersisa.
- Chrome memverifikasi login, pemulihan sesi setelah refresh, redirect, pembuatan akun, penggantian password, penolakan akses non-admin, logout, dan layout 390 px.
- Typecheck, lint, production build, dan 32 tes lulus. Empat akun uji dan sesi terkait telah dibersihkan. Sebelum penggunaan pertama, owner perlu membuat akun admin sendiri dengan bootstrap di atas.
