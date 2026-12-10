# Deployment portofolio Stockify ERP

Satu Render Free Web Service menjalankan Express pada runtime Node.js dan menyajikan build React pada origin HTTPS yang sama. Render mengelola sertifikat publik dan meneruskan request ke listener HTTP internal. Semua akses database bisnis memakai API `/api`. Database portofolio adalah proyek Supabase Free `stockify-erp-prod` yang terpisah dari development. [Render Web Services](https://render.com/docs/web-services)

## Supabase Free

1. Buat proyek `stockify-erp-prod` pada paket Free dan simpan password admin di password manager. Bila kuota Free habis, minta keputusan owner. Pada dashboard proyek baru, matikan **Enable Data API** melalui **Integrations → Data API**. Di **Database Settings → SSL Configuration**, unduh CA dan aktifkan penegakan SSL sebelum ada klien. [Data API](https://supabase.com/docs/guides/api/securing-your-api#disable-the-data-api) · [Penegakan SSL](https://supabase.com/docs/guides/platform/ssl-enforcement)
2. Gunakan **Connect → Session pooler** port `5432`, yang mendukung IPv4 di Free. Cocokkan nama, project ref, dan host yang ditampilkan dashboard. Simpan konfigurasi administrasi pada `.cache/supabase/stockify-erp-prod.env`, dengan `SUPABASE_PROJECT_REF`, `DIRECT_URL`, dan `DATABASE_URL` yang awalnya kosong. Taruh CA pada `.cache/supabase/stockify-erp-prod-ca.pem`. `DIRECT_URL` memakai user `postgres.<project-ref>`, database `postgres`, `schema=stockify`, `sslmode=verify-full`, dan path absolut CA yang di-URL-encode. Jika CA proyek belum memvalidasi session pooler, cocokkan rantai CA endpoint sampai identitas TLS dapat diverifikasi. [Koneksi Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
3. Setelah identitas proyek dan izin owner diverifikasi, gunakan prosedur role `stockify_runtime` dalam panduan database. Buat password runtime berbeda dari admin. Terapkan delapan migrasi yang telah diterima dengan `db:migrate:deploy` dari proses konfigurasi portofolio. Periksa status dan checksum hingga `20261210000700_security_audit`. Jalankan `db:seed`, `db:verify` dan `auth:bootstrap`. Seed menghasilkan **Stockify ERP Demo**, IDR, `Asia/Jakarta`. Simpan password admin aplikasi secara privat. [Panduan database](DATABASE.md) · [Bootstrap admin](AUTHENTICATION.md#privilege-database-dan-bootstrap)

Proses administrasi menggunakan konfigurasi portofolio yang dimuat secara eksplisit. Verifikasi proyek dan role sebelum setiap operasi tulis. Jalankan migrasi dari mesin operator dengan konfigurasi admin yang terpisah dari aplikasi.

## Konfigurasi Render

Login ke Render via GitHub. Pada instalasi Render GitHub App pilih **Only select repositories**, lalu pilih `willi121718/Stockify-erp`. Buka **New → Web Service → Git Provider**, pilih repo tersebut dan gunakan **Node**, branch `master`, **Free**, dan satu instans. Biarkan **Root Directory** kosong agar seluruh workspace tersedia. Matikan **Auto-Deploy**. [Integrasi Render dengan GitHub](https://render.com/docs/github)

| Pengaturan | Nilai |
| --- | --- |
| Build Command | `npm ci --include=dev && VITE_API_URL= npm run build` |
| Start Command | `node apps/api/dist/server.js` |
| Health Check Path | `/api/ready` |
| `NODE_VERSION` | `24.21.0` |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `PORT` | Gunakan nilai yang disediakan Render. |
| `WEB_ORIGIN` | URL HTTPS `onrender.com` yang ditetapkan untuk service, tanpa slash akhir. |
| `SERVE_WEB` | `true` |
| `TRUST_PROXY` | `1` untuk satu hop ingress Render. Konfirmasi perilaku forwarding, HTTPS, dan pembatas login pada service aktual sebelum membagikan akses demo. |
| `SUPABASE_PROJECT_REF` | Project ref `stockify-erp-prod`. |
| `DATABASE_URL` | Isi rahasia melalui **Environment**. Gunakan URI `stockify_runtime.<project-ref>` dengan `schema=stockify`, `sslmode=verify-full`, dan `sslrootcert=%2Fetc%2Fsecrets%2Fsupabase-ca.pem` untuk CA yang telah divalidasi. |

`npm ci` menjalankan `prisma generate` melalui `postinstall` API. `VITE_API_URL` kosong saat build mengaktifkan request relatif `/api`. Build frontend ada di `apps/web/dist`. Express menyajikan index React untuk navigasi SPA dan mempertahankan respons JSON untuk route API serta asset yang tidak ditemukan. Pada **Environment → Secret Files**, simpan CA yang divalidasi sebagai `supabase-ca.pem`. Simpan `DIRECT_URL` dan variabel bootstrap pada mesin operator. Setelah database siap, pilih **Manual Deploy → Deploy a specific commit** dan masukkan SHA yang telah lulus CI. [Versi Node di Render](https://render.com/docs/node-version) · [Secret Files](https://render.com/docs/configure-environment-variables#secret-files) · [Deploy SHA tertentu](https://render.com/docs/deploys#deploying-a-specific-commit)

## Verifikasi sebelum akses demo

- Catat SHA deploy aktual dan URL dari dashboard. Periksa sertifikat HTTPS, redirect HTTP, health dan readiness HTTP 200, CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, dan `Cache-Control` pada respons sensitif. Muat asset dan buka rute langsung dalam Chrome untuk memeriksa CSP dan SPA fallback.
- Verifikasi hasil trust satu hop pada service aktual agar header dari klien tidak menentukan alamat yang dipakai pembatas login. Periksa cookie `Secure`, `HttpOnly`, `SameSite=Lax`, path `/api` dan host-only, penolakan origin CSRF/CORS, revokasi sesi, dan HTTP 429 untuk percobaan login yang melampaui batas. Gunakan akun sintetis yang diotorisasi dan simpan tangkapan layar pada `tmp/` tanpa kredensial. [Panduan trust proxy Express](https://expressjs.com/guide/behind-proxies/)
- Jalankan smoke pembelian, penerimaan, penjualan, pengeluaran, saldo, finance, dashboard, CSV, audit dan logout pada database portofolio. Cocokkan hasil dengan jumlah yang dihitung sebelum transaksi. Bersihkan fixture uji, catat bukti preservasi data, dan pastikan akun uji berkewenangan tinggi sudah dicabut.

## Backup, rollback, dan batas Free

- Simpan logical backup `stockify` dari endpoint admin yang terverifikasi pada penyimpanan privat dan terenkripsi. Gunakan `pg_dump` dengan versi yang kompatibel, `--format=custom --schema=stockify`, TLS `verify-full`, dan input password via prompt atau secret store. Jangan simpan dump pada repository. Catat checksum dan uji `pg_restore --list`. Untuk uji pemulihan, gunakan database disposable yang diotorisasi, siapkan role yang diperlukan dan verifikasi skema, izin, serta data sesudah restore. Daftar arsip saja belum membuktikan restore. [Backup Supabase Free](https://supabase.com/docs/guides/platform/backups)
- Gunakan **Deploys → Rollback** pada deployment yang sudah lulus dan kompatibel dengan skema. Untuk build ulang gunakan SHA tersebut melalui **Deploy a specific commit**. RC1 `3302851f66f033f8cc9bcd17fd9f0bd99589e58d` adalah baseline aplikasi. Build RC1 membutuhkan penyajian frontend terpisah karena adapter Express baru ditambahkan pada WP-G01. Jika deployment pertama bermasalah, batasi akses dan perbaiki rilis sebelum promosi. Pemulihan database adalah operasi terpisah yang memerlukan persetujuan owner. [Render Rollbacks](https://render.com/docs/rollbacks)
- Render Free dapat tidur setelah 15 menit tanpa trafik dan memerlukan sekitar satu menit untuk bangun. Kuota 750 jam instans berlaku per workspace per bulan. Pantau juga kuota bandwidth dan menit build. Supabase Free membatasi dua proyek aktif, kapasitas database 500 MB, dan dapat menjeda proyek setelah satu minggu dengan aktivitas rendah. Pembatas in-memory berlaku untuk satu proses dan direset saat restart atau cold start. Pantau kuota melalui dashboard kedua penyedia. [Render Free](https://render.com/docs/free) · [Supabase Free](https://supabase.com/pricing) · [Project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)

## Bukti eksekusi

RC1 lokal dan GitHub lulus 89 tes unik pada checkpoint yang diterima. Untuk WP-G01, typecheck, lint, build produksi, dan tiga pengujian terarah adapter lulus. Entrypoint terkompilasi menyajikan build Vite dan navigasi SPA pada listener yang sama dengan API. Pengujian lokal memeriksa batas route, liveness HTTP 200, CSP, pengaturan ingress, dan penghentian proses. URL dan SHA deploy, migrasi portofolio, verifikasi Chrome dan keamanan hosting, smoke bisnis, biaya aktual, serta hasil backup dan restore menunggu provisioning dan verifikasi aktual. [CI RC1](https://github.com/willi121718/Stockify-erp/actions/runs/48604090314)
