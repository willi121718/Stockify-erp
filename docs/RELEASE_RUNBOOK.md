# Runbook Stockify ERP v1 RC1

RC1 mencakup alur inventaris, pembelian, penjualan, dashboard, laporan, ekspor CSV, dan administrasi dalam satu organisasi. Audit administratif mengikuti scope WP-F01. Timeline lengkap perubahan master ditunda. Work package ini menyiapkan kandidat untuk pemeriksaan deployment WP-G01 dan persetujuan rilis Project Manager.

## Build dan konfigurasi

Gunakan Node.js 24 dan npm 11. Mulai dari checkout bersih commit yang disetujui dan pertahankan `package-lock.json`.

```sh
npm ci
npm run typecheck
npm run lint
npm test -- -- --maxWorkers=1 --testTimeout=15000
npm run build
```

Instalasi workspace API menjalankan `prisma generate` melalui postinstall. Jika lifecycle scripts sengaja dilewati dalam proses build yang disetujui, jalankan `npm run db:generate -w @stockify/api` sebelum typecheck atau build. `apps/web/dist` adalah artefak statis frontend. `apps/api/dist/server.js` adalah entrypoint API dan memakai dependensi runtime yang terpasang melalui lockfile. Jalankan `npm run start -w @stockify/api` dengan konfigurasi production tersedia pada proses.

| Lingkungan | Variabel | Nilai atau sumber |
| --- | --- | --- |
| Build frontend | `VITE_API_URL` | Kosong untuk frontend dan reverse proxy `/api` di satu origin. Jika API berada pada origin lain yang same-site, gunakan origin HTTPS kanonis seperti `https://api.example.test`. Nilai ini publik dan dimasukkan ke bundle saat build. |
| Runtime API | `NODE_ENV` | `production`. |
| Runtime API | `WEB_ORIGIN` | Origin frontend kanonis seperti `https://erp.example.test`, tanpa path atau slash akhir. |
| Runtime API | `HOST`, `PORT` | Default `127.0.0.1` dan `3001`. Sesuaikan dengan jaringan privat ingress yang dipilih. |
| Runtime API | `TRUST_PROXY` | Kosong secara default. Gunakan alamat IP proxy tepercaya atau `1` bila ingress terverifikasi selalu satu hop. |
| Runtime API | `SERVE_WEB` | `true` untuk menyajikan `apps/web/dist` dan fallback SPA dari Express. Gunakan build frontend yang sama dengan API. |
| Runtime API | `SUPABASE_PROJECT_REF`, `DATABASE_URL` | Project ref konfigurasi tujuan dan URI rahasia role `stockify_runtime`. URL mengarah ke database `postgres`, schema `stockify`, port `5432`, dan TLS `verify-full`. |
| Administrasi | `SUPABASE_PROJECT_REF`, `DIRECT_URL` | Project ref yang sama dan URI rahasia admin `postgres`. Salurkan hanya ke proses migrasi, seed terkontrol, bootstrap, atau pemeriksaan izin. |

Simpan URI dan CA pada secret store atau storage lokal yang dibatasi. Gunakan path CA absolut dalam `sslrootcert` dengan URL encoding. Runtime memverifikasi nama host dan CA melalui `verify-full`. Prisma CLI memetakan CA ke `sslcert` dan memakai `sslmode=require&sslaccept=strict` pada workflow repositori. Gunakan direct endpoint bila konektivitas mendukungnya, atau Supabase session pooler port 5432. Pertahankan pemisahan URL admin dan runtime serta Data API nonaktif. [Panduan database](DATABASE.md)

## Urutan administrasi dan startup

1. Cocokkan commit, target Supabase, role koneksi, CA, dan status backup dengan operator. Jalankan `npm run db:migrate:status -w @stockify/api` dari proses administrasi. RC1 mengharapkan migrasi terbaru `20261210000700_security_audit`.
2. Jika ada migrasi tertunda yang ditinjau dan diotorisasi, jalankan `npm run db:migrate:deploy -w @stockify/api`. Periksa kembali status dan jalankan `npm run db:verify -w @stockify/api`. Skip deploy saat status selaras. Startup API hanya membuka listener dan koneksi runtime.
3. Pada database baru yang disetujui, seed satu organisasi dengan `npm run db:seed -w @stockify/api` melalui proses administrasi. Bootstrap admin pertama dengan `npm run auth:bootstrap -w @stockify/api`. Setel `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, dan `BOOTSTRAP_ADMIN_PASSWORD` secara privat untuk operasi tersebut dan hapus dari environment setelahnya. Gunakan alur input lokal yang didokumentasikan. [Panduan bootstrap admin](AUTHENTICATION.md#privilege-database-dan-bootstrap)
4. Publikasikan build frontend pada hosting statis yang mengembalikan `index.html` untuk rute React. Teruskan `/api` ke Express bila memakai satu origin. Mulai proses Express dari build yang sama dengan environment runtime. Periksa `GET /api/health` dan `GET /api/ready` sebelum mengalihkan trafik.
5. Sediakan akun demo berhak minimum dan data sintetis. Registrasi publik berada di luar scope. Simpan akun admin secara privat dan kelola akun demo melalui admin yang berwenang.

## Ingress dan pemeriksaan WP-G01

- Gunakan HTTPS untuk halaman dan API. Verifikasi cookie host-only `Secure`, `HttpOnly`, `SameSite=Lax`, dan path `/api` di browser. Pastikan origin login dan permintaan mutasi sama persis dengan `WEB_ORIGIN`. CORS hanya mengizinkan kredensial untuk origin tersebut.
- Tentukan IP proxy yang dipercaya dan timpa header forwarding dari klien pada ingress. Verifikasi HSTS dan header keamanan aktual di domain deployment. Terapkan CSP frontend dengan script self, framing ditolak, dan `connect-src` terbatas pada origin yang digunakan. Uji CSS, chart, navigasi, dan unduhan CSV terhadap kebijakan yang dipasang.
- Mulai dengan frontend statis, satu proses Express persisten, dan Supabase PostgreSQL. Validasi pembatasan login, laporan, dan ekspor di ingress bila topologi memiliki beberapa instans atau proses ephemeral. Pembatas in-memory berlaku per proses.
- Uji smoke login, transaksi, laporan, audit, pengaturan, dan logout dari browser. Konfirmasi API liveness/readiness, RBAC representatif, TLS database dan izin runtime. Gunakan laporan tugas dan [kontrol keamanan](SECURITY.md) sebagai checklist pelengkap.
- Batasi akses log operator, pantau startup dan readiness, dan hindari mencatat body sensitif, cookie, atau URL berkredensial. Verifikasi bahwa artefak publik hanya berisi konfigurasi frontend yang memang publik.

## Backup dan rollback

Baseline yang diterima sebelum persiapan RC1 adalah `13fd6a366011ae45d254a9b4ef3e2042a2aca898`. Catat commit build yang sedang melayani trafik dan simpan artefaknya bersama konfigurasi deployment tanpa rahasia. Gunakan commit tersebut untuk rollback aplikasi.

1. Sebelum migrasi production, operator database menyiapkan backup dengan akses terbatas dan mencatat waktu, cakupan data, serta prosedur pemulihan. Uji restore pada lingkungan terisolasi sebelum mengandalkannya. Silangkan hasil dengan skema dan data yang diharapkan. Simpan backup di storage privat yang disetujui.
2. Jika kandidat gagal sesudah rollout, hentikan promosi trafik, catat kegagalan, dan cek kompatibilitas build sebelumnya terhadap skema saat ini. Pakai artefak sebelumnya atau checkout commit tersebut di direktori bersih, jalankan `npm ci`, lalu build ulang. Pulihkan konfigurasi aplikasi melalui secret store. Verifikasi readiness dan smoke sebelum membuka trafik lagi.
3. Rollback aplikasi mempertahankan database selama kompatibilitas terbukti. Bila data atau skema perlu dipulihkan, operator database dan owner menyetujui titik pemulihan serta dampak terhadap perubahan setelah backup. Lakukan pemulihan terkontrol pada target terverifikasi. Hindari reset, db push, dan perubahan sejarah migrasi sebagai prosedur rollback.
4. Gunakan bukti WP-G01 untuk verifikasi deployment dan arsip backup. Uji isolated database restore pada target yang disetujui sebelum mengandalkan prosedur pemulihan. Bukti lokal WP-F02 mencakup build dan lifecycle kandidat.

## Identitas kandidat dan CI

CI memeriksa push dan pull request ke `master` dengan izin baca, instalasi lockfile, typecheck, lint, tes satu worker, dan build production. Cloud smoke dijalankan manual dengan fixture terisolasi setelah otorisasi. Cocokkan SHA kandidat dengan SHA pada run GitHub Actions sebelum mengajukan penerimaan.

## Bukti verifikasi RC1

| Pemeriksaan | Hasil |
| --- | --- |
| Build dari checkout bersih | `npm ci` dengan Node.js `24.21.0` dan npm `11.19.0` menghasilkan Prisma Client. Typecheck, lint, 89 tes sumber unik, dan build lulus. Terdapat 66 tes API dan 23 tes web. Lockfile tetap sama. |
| Mode production | Express terkompilasi memakai `NODE_ENV=production` dan hanya menerima kredensial database runtime. Build Vite dilayani pada origin HTTPS loopback yang sama. `/api/health` dan `/api/ready` mengembalikan HTTP 200 dengan respons yang telah disanitasi. Handler `SIGTERM` menutup Prisma dan listener. Proses keluar dengan kode 0. |
| Supabase development | PO dan Goods Receipt menambah 10 unit. Sales Order dan Goods Issue mengurangi 4 unit. Saldo akhir 6 unit dengan urutan posting 2. Dashboard dan Financial Summary mencatat kenaikan masing-masing Rp121,00 untuk penerimaan dan Rp100,80 untuk pengeluaran. CSV menampilkan `6.000`. |
| Browser dan keamanan | Chrome memverifikasi login, cookie `Secure`, dashboard, audit perubahan nama akun fixture, dan logout. Pemeriksaan API mencakup cookie `HttpOnly` dan `SameSite=Lax`, HTTP 401 dan 403, isolasi nominal untuk Warehouse, CSRF, CORS, revokasi sesi, dan pengaturan organisasi baca-saja. Bukti WP-F01 dipakai kembali untuk kontrol append-only dan audit dependensi. |
| Migrasi dan cleanup | Prisma melaporkan skema mutakhir. Delapan checksum cocok hingga `20261210000700_security_audit`. Koneksi admin dan runtime terpisah dengan TLS `verify-full`. Seluruh fixture dibersihkan dan fingerprint 24 tabel identik sebelum dan sesudah pengujian. Proses uji, profil Chrome, kunci, dan CA HTTPS loopback dibersihkan. |
| Backup Git dan CI | SHA `3302851f66f033f8cc9bcd17fd9f0bd99589e58d` terverifikasi pada `master` lokal dan remote privat. CI lulus pada SHA itu. [GitHub Actions RC1](https://github.com/willi121718/Stockify-erp/actions/runs/48604090314) |

Pemeriksaan HTTPS loopback mencakup perilaku aplikasi dan browser. WP-G01 memeriksa domain deployment, konfigurasi hosting, dan integritas arsip backup. Isolated database restore belum diuji dan tetap PARTIAL pada G01-08. [Bukti deployment](DEPLOYMENT.md) · [Rilis v1](RELEASE_V1.md)

## Jurnal Belajar Bagian 3

Build dari checkout bersih dengan lockfile memberi pembanding terhadap kondisi workstation. Vitest pernah menghitung empat tes laporan dua kali karena menemukan salinan terkompilasi di `dist`. Konfigurasi API kini mengecualikan `dist` dari pencarian tes dan file tes dari build. Startup entrypoint terkompilasi di balik HTTPS lokal memeriksa konfigurasi production dan cookie melalui browser. SHA kandidat menghubungkan remote backup, hasil CI, dan artefak yang telah diuji. Saat rollback aplikasi, cek kompatibilitas skema sebelum memakai build sebelumnya. Pemulihan skema atau data memerlukan backup yang sudah diuji restore dan keputusan operator.
