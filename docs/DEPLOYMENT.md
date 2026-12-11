# Deployment portofolio Stockify ERP

Vercel Hobby menyajikan build React statis dan menjalankan Express sebagai satu Node.js Function pada origin HTTPS yang sama. Gunakan paket ini untuk portofolio pribadi nonkomersial. Semua akses database bisnis memakai `/api` dan proyek Supabase Free `stockify-erp-prod` yang terpisah dari development. Render tetap tersedia sebagai alternatif. [Vercel Hobby](https://vercel.com/docs/plans/hobby)

Origin portofolio yang digunakan untuk verifikasi adalah [`https://stockify-erp-three.vercel.app`](https://stockify-erp-three.vercel.app). Source deployment produksi yang dikonfirmasi owner adalah `1f4b9dd6cb6683fcad4b9d518ad187be8601363c`. SHA itu cocok dengan commit berstatus sukses dari integrasi Vercel di GitHub. Hash aset JavaScript yang dilayani cocok dengan build lokal. [CI pada SHA runtime](https://github.com/willi121718/Stockify-erp/actions/runs/48735508448)

## Supabase Free

1. Buat proyek `stockify-erp-prod` pada paket Free dan simpan password admin di password manager. Bila kuota Free habis, minta keputusan owner. Pada dashboard proyek baru, matikan **Enable Data API** melalui **Integrations → Data API**. Di **Database Settings → SSL Configuration**, unduh CA dan aktifkan penegakan SSL sebelum ada klien. [Data API](https://supabase.com/docs/guides/api/securing-your-api#disable-the-data-api) · [Penegakan SSL](https://supabase.com/docs/guides/platform/ssl-enforcement)
2. Gunakan **Connect → Session pooler** port `5432`, yang mendukung IPv4 di Free. Cocokkan nama, project ref, dan host yang ditampilkan dashboard. Simpan konfigurasi administrasi pada `.cache/supabase/stockify-erp-prod.env`, dengan `SUPABASE_PROJECT_REF`, `DIRECT_URL`, dan `DATABASE_URL` yang awalnya kosong. Taruh CA pada `.cache/supabase/stockify-erp-prod-ca.pem`. `DIRECT_URL` memakai user `postgres.<project-ref>`, database `postgres`, `schema=stockify`, `sslmode=verify-full`, dan path absolut CA yang di-URL-encode. Jika CA proyek belum memvalidasi session pooler, cocokkan rantai CA endpoint sampai identitas TLS dapat diverifikasi. [Koneksi Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
3. Setelah identitas proyek dan izin owner diverifikasi, gunakan prosedur role `stockify_runtime` dalam panduan database. Buat password runtime berbeda dari admin. Terapkan delapan migrasi yang telah diterima dengan `db:migrate:deploy` dari proses konfigurasi portofolio. Periksa status dan checksum hingga `20261210000700_security_audit`. Jalankan `db:seed`, `db:verify` dan `auth:bootstrap`. Seed menghasilkan **Stockify ERP Demo**, IDR, `Asia/Jakarta`. Simpan password admin aplikasi secara privat. [Panduan database](DATABASE.md) · [Bootstrap admin](AUTHENTICATION.md#privilege-database-dan-bootstrap)

Proses administrasi menggunakan konfigurasi portofolio yang dimuat secara eksplisit. Verifikasi proyek dan role sebelum setiap operasi tulis. Jalankan migrasi dari mesin operator dengan konfigurasi admin yang terpisah dari aplikasi.

## Konfigurasi Vercel

Login via GitHub pada akun Hobby pribadi. Beri integrasi Vercel akses hanya ke repo privat `willi121718/Stockify-erp`. Dari **Add New → Project**, impor repo itu dan gunakan **Production Branch** `master`, **Framework Preset** Other, dan **Root Directory** root repo. Gunakan Node.js 24.x dan aktifkan Fluid Compute serta **Automatically expose System Environment Variables**. [Batas repositori Hobby](https://vercel.com/docs/limits) · [Node.js di Vercel](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

| Pengaturan | Nilai |
| --- | --- |
| Install Command | `npm ci --include=dev` |
| Build Command | `VITE_API_URL= npm run build` |
| Output Directory | `apps/web/dist` |
| Function | `api/stockify.mjs`, Node.js, Seoul `icn1`, `maxDuration` 20 detik dari `vercel.json`. |
| `WEB_ORIGIN` | URL HTTPS produksi yang dipilih dari halaman Domains, tanpa slash akhir. |
| `SUPABASE_PROJECT_REF` | Project ref `stockify-erp-prod`. |
| `DATABASE_URL` | URI role `stockify_runtime` pada shared Transaction Pooler port `6543`, schema `stockify`, `sslmode=verify-full`. |
| `DATABASE_CA_BASE64` | Isi base64 dari file PEM CA PostgreSQL Supabase yang telah diverifikasi. |

Tambahkan ke **Settings → Environment Variables** untuk **Production** saja. Tandai `DATABASE_URL` dan `DATABASE_CA_BASE64` sebagai Sensitive. Simpan `DIRECT_URL` dan kredensial bootstrap di mesin operator. Pertahankan nilai `VITE_API_URL` kosong saat build. Jika deploy pertama diperlukan untuk mendapatkan domain, API mengembalikan JSON 503 hingga konfigurasi produksi lengkap. Tetapkan `WEB_ORIGIN` menggunakan domain yang ditampilkan, kemudian deploy ulang commit yang telah lulus CI. Preview selalu mengembalikan JSON 503 dari API dan tidak membuka pool. [Environment Vercel](https://vercel.com/docs/deployments/environments)

Handler memakai satu klien Prisma dan maksimal satu koneksi `pg` per instans. `attachDatabasePool` mempertahankan waktu untuk menutup koneksi idle setelah permintaan. PrismaPg 7.10.1 mengirim query tanpa nama prepared statement karena tidak ada `statementNameGenerator`. Transaksi dan advisory lock tetap terikat pada transaksi. CA dipasok langsung ke `pg` dengan verifikasi sertifikat dan hostname. Express mempercayai satu hop dari Vercel dan mencocokkan host terhadap origin yang dikonfigurasi. Verifikasi forwarding dan batas tersebut pada URL aktual. [Transaction Pooler](https://supabase.com/docs/guides/database/connecting-to-postgres#shared-pooler-transaction-mode) · [Request headers Vercel](https://vercel.com/docs/headers/request-headers)

### Pembatas login sebelum akses demo

Di **Firewall → Configure**, aturan **Stockify Login Rate Limit** menggunakan **Request Method = POST** dan **Request Path** regex `^/[aA][pP][iI]/[aA][uU][tT][hH]/[lL][oO][gG][iI][nN]/?$`. Counting key **IP**, fixed window **60 detik**, batas **10 request**, dan tindakan default **HTTP 429**. Owner mengonfirmasi publikasi matcher tersebut. Gunakan hanya kuota Hobby yang tercantum pada dashboard. Hobby mendukung satu aturan rate limit dan satu juta request yang diizinkan. [Vercel WAF Rate Limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)

Uji produksi dari satu IP pada 11 Desember 2026 pukul 15.38 WIB mengirim 11 POST invalid dalam 1,874 detik. Sepuluh respons awal HTTP 400 dan request ke-11 HTTP 429. Uji mencakup variasi huruf dan trailing slash. Respons terakhir memuat `x-vercel-mitigated: deny`. Bentuk respons berbeda dari JSON limiter Express. ID request Vercel `sin1::zkvds-1796978331740-075220b017d9` dapat dipakai untuk mencocokkan event Firewall.

Rate limit Firewall berlaku per IP. Rate limit aplikasi untuk login, laporan, dan CSV berlaku per instans, direset saat cold start, dan berfungsi sebagai pelengkap.

## Alternatif Render

Pada Render, satu Free Web Service menjalankan Express dan menyajikan build React dari proses yang sama. Render mengelola TLS publik dan meneruskan request ke listener HTTP internal. [Render Web Services](https://render.com/docs/web-services)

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
- Pada Vercel Hobby, buka **Project Overview → Production Deployment → Instant Rollback** dan pilih deployment produksi tepat sebelumnya yang kompatibel. Periksa origin, environment yang disimpan pada deployment lama, skema delapan migrasi, health, readiness, dan login sebelum membuka akses. Jika deployment sebelumnya belum lulus, build ulang SHA Vercel yang sehat melalui **Deployments → Create Deployment**. Rollback aplikasi mengalihkan trafik. Pemulihan database memerlukan persetujuan owner dan target pemulihan tersendiri. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)
- Pada Render, gunakan **Deploys → Rollback** untuk deployment yang sudah lulus dan kompatibel dengan skema. Untuk build ulang gunakan **Deploy a specific commit**. RC1 `3302851f66f033f8cc9bcd17fd9f0bd99589e58d` adalah baseline aplikasi dengan penyajian frontend terpisah. [Render Rollbacks](https://render.com/docs/rollbacks)
- Render Free dapat tidur setelah 15 menit tanpa trafik dan memerlukan sekitar satu menit untuk bangun. Kuota 750 jam instans berlaku per workspace per bulan. Pantau juga kuota bandwidth dan menit build. Supabase Free membatasi dua proyek aktif, kapasitas database 500 MB, dan dapat menjeda proyek setelah satu minggu dengan aktivitas rendah. Pembatas in-memory berlaku untuk satu proses dan direset saat restart atau cold start. Pantau kuota melalui dashboard kedua penyedia. [Render Free](https://render.com/docs/free) · [Supabase Free](https://supabase.com/pricing) · [Project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- Vercel Hobby ditujukan untuk portofolio pribadi nonkomersial. Pantau kuota termasuk satu juta invocation fungsi dan empat CPU-jam aktif. Cold start serta batas koneksi Transaction Pooler tetap dapat memengaruhi respons. [Kuota Vercel Hobby](https://vercel.com/docs/plans/hobby)

Backup WP-G01 dibuat pada 11 Desember 2026 pukul 15.29 WIB sebelum penulisan fixture. Arsip terenkripsi AES-256-GCM berada di `.cache/supabase/`, dengan kunci tersegel DPAPI untuk profil Windows yang membuat backup. Integritas GCM dan SHA-256 diverifikasi. `pg_restore --list` menemukan 25 entri data tabel dan parser membaca seluruh arsip tanpa menjalankan SQL. Restore ke database disposable belum diuji. Owner memegang arsip, kunci, dan akses profil Windows tersebut. Operator memverifikasi checksum dan melakukan pemulihan hanya pada target terpisah yang disetujui. PM menerima WP-G01 dengan keterbatasan isolated database restore G01-08 yang tetap PARTIAL.

## Bukti eksekusi

- **Database.** Delapan migrasi terverifikasi, role runtime terpisah, organisasi IDR dengan zona Asia/Jakarta, dan admin owner aktif. Uji baca-saja melalui Transaction Pooler mengonfirmasi `verify-full`, TLS backend, advisory lock eksklusif, dan pelepasannya saat rollback.
- **Hosting.** HTTP 308 mengarah ke HTTPS dengan TLS 1.3. `/api/health` dan `/api/ready` memberi HTTP 200 dari region `icn1`. Halaman utama dan rute SPA memuat aset produksi. API tidak dikenal mengembalikan JSON 404. CSP, HSTS, `DENY`, `nosniff`, referrer policy, no-store respons autentikasi, error JSON tersanitasi, CSRF 403, dan penolakan origin CORS terverifikasi.
- **Smoke bisnis.** PO dan penerimaan menambah `10.000` unit. SO dan pengeluaran mengurangi `4.000` unit. Saldo akhir `6.000` dan ledger berisi dua posting. Dashboard serta Financial Summary cocok dengan Rp121,00 penerimaan dan Rp100,80 pengeluaran. CSV berisi satu baris fixture dengan saldo `6.000`. Warehouse mendapat 403 pada mutasi admin dan proyeksinya menyembunyikan nominal. Manager dapat membaca audit fixture dan Admin dapat membaca pengaturan organisasi.
- **Browser dan cleanup.** Chrome 158 pada domain produksi memverifikasi login akun uji, cookie `Secure`, `HttpOnly`, `SameSite=Lax`, dashboard, riwayat stok, logout, dan HTTP 401 saat sesi yang telah dicabut dipakai kembali. Dua rangkaian fixture dibersihkan dalam cakupan yang disetujui. Residual fixture nol. Fingerprint 24 tabel yang diperiksa, termasuk riwayat migrasi, identik sebelum dan sesudah pengujian.
