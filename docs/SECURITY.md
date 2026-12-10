# Keamanan kandidat deployment portofolio

WP-F01 menyiapkan Stockify ERP untuk demonstrasi personal dengan data sintetis, API nyata, dan PostgreSQL terpisah. Izin publikasi tetap menjadi keputusan Project Manager setelah verifikasi deployment.

## Tinjauan terarah

| Kontrol awal | Temuan | Dampak rilis | Perubahan |
| --- | --- | --- | --- |
| URL PostgreSQL tervalidasi dan peran admin/runtime terpisah | Startup production dapat membuka listener tanpa konfigurasi database. Bundle web dapat memakai default API localhost. | Tinggi untuk kegagalan deployment. Endpoint kesehatan proses saja tidak membuktikan aplikasi siap. | Wajibkan URL runtime dan origin HTTPS, periksa kesiapan skema, dan gunakan route frontend `/api` sebagai default production. |
| CORS satu origin, CSRF melalui pemeriksaan Origin, respons kesalahan umum | API belum mengirim header hardening seragam. Batas URL dan header belum dinyatakan di konfigurasi aplikasi. | Sedang sebagai penguatan lapisan HTTP. | Terapkan CSP API, penolakan framing, nosniff, kebijakan referrer, no-store, batas URL/header/body, dan HTTPS production. |
| Login dibatasi per IP dan Express mengabaikan header proxy secara default | Menempatkan API di belakang proxy memerlukan daftar proxy yang diketahui. Aktivitas login lintas IP dapat menambah pekerjaan Argon2. | Sedang pada demonstrasi publik, bergantung pada ingress. | Validasi alamat proxy eksplisit dan batasi empat proses login aktif per instans. |
| Batas periode, pagination, dan 5.000 baris per ekspor | Pemanggilan laporan mahal berulang belum dibatasi per akun. | Sedang untuk ketersediaan API. | Terapkan batas per akun yang dibagi lintas laporan, dashboard, dan ringkasan. |
| Histori dokumen dan sesi tersedia | Perubahan peran, status, reset password, serta pengaturan organisasi belum memiliki catatan audit administratif yang persisten. | Sedang untuk penelusuran perubahan keamanan. | Catat event metadata di transaksi yang sama dan tampilkan daftar baca-saja untuk Manager. |

Proteksi Argon2id, hash sesi, expiry, revoke, pemisahan lima peran, proyeksi finansial, transaksi posting, dan sanitasi CSV mengikuti baseline yang telah diterima. Tinjauan ini memakai pemeriksaan terarah pada entry point dan kontrol WP-F01.

## Konfigurasi production

| Variabel | Kontrak |
| --- | --- |
| `NODE_ENV` | Setel `production` pada API. Startup production membutuhkan runtime PostgreSQL serta origin web eksplisit. |
| `DATABASE_URL` dan `SUPABASE_PROJECT_REF` | Gunakan role `stockify_runtime` dengan project ref yang cocok, session pooler atau direct port 5432, schema `stockify` dan `sslmode=verify-full`. Sertakan path CA lokal melalui `sslrootcert` bila dibutuhkan. |
| `DIRECT_URL` | Simpan hanya pada lingkungan administrasi/migrasi. API publik memakai koneksi runtime. |
| `WEB_ORIGIN` | Satu origin HTTPS kanonis tanpa path, query, fragment atau kredensial. |
| `HOST` dan `PORT` | Pilih IP bind sesuai topologi dan port 1–65535. Default production `127.0.0.1:3001`. Atur bind eksternal hanya bila jaringan hosting membatasi ingress langsung ke backend. |
| `TRUST_PROXY` | Kosong secara default. Jika diperlukan, daftar maksimal 16 alamat IP proxy yang terverifikasi, dipisah koma. Ingress harus membuang dan mengganti header forwarding dari klien. |
| `VITE_API_URL` | Kosong untuk frontend dan API pada origin yang sama melalui route `/api`. Untuk API terpisah gunakan origin HTTPS same-site tanpa path. Variabel ini adalah nilai publik. |

Sediakan rahasia dengan mekanisme environment platform. File `.env`, CA lokal, dan artefak uji tetap diabaikan Git. URL yang mengaktifkan TLS lemah atau role database yang keliru ditolak. API menolak konfigurasi yang mematikan verifikasi sertifikat global ketika database digunakan. Respons kesalahan tak terduga memakai pesan umum. Readiness memeriksa organisasi dan akses ke tabel audit tanpa memaparkan detail infrastruktur.

## HTTP, sesi, dan pembatasan

API production menerima permintaan bisnis melalui HTTPS langsung atau melalui proxy yang alamatnya dikonfigurasi. Probe `GET/HEAD /api/health` dan `/api/ready` dapat memakai HTTP internal. API mengirim HSTS pada permintaan HTTPS yang terverifikasi. CSP API menolak resource dan framing. Respons API memakai `Cache-Control: no-store`. URL dibatasi 4.096 karakter, header 8 KiB, dan JSON 16 KiB. Body JSON terkompresi ditolak.

Cookie sesi host-only memakai `HttpOnly`, `Secure` pada HTTPS, `SameSite=Lax`, path `/api`, dan expiry delapan jam. CORS credentialed memakai satu origin eksplisit. Metode tidak aman memerlukan header `Origin` yang cocok. Cookie dikirim browser pada topologi same-site yang kompatibel. Admin mengelola akun. Perubahan password, reset, perubahan peran, dan perubahan status mencabut sesi sesuai kebijakan autentikasi.

Pembatas in-memory mempunyai maksimal 2.000 entri kunci per kontainer pembatas dan jendela 60 detik. Login menerima 10 percobaan per IP dan maksimal empat login aktif per instans. Dashboard, ringkasan keuangan, dan daftar laporan memakai satu batas bersama 60 baca per akun per menit. Tujuh ekspor memakai batas bersama 10 per akun per menit. Batas server untuk filter, halaman, dan jumlah baris tetap berlaku. Kebijakan pembatas berlaku per proses dan kehilangan state saat proses dimulai ulang.

## Audit, pengaturan, dan DB

`GET /api/audit` menampilkan audit administratif dengan pagination, khusus Manager. Pencatatan mencakup pembuatan akun, perubahan nama/peran/status akun, reset password, penggantian password pribadi, dan perubahan nama organisasi. Rekaman memuat aktor, jenis tindakan, identitas target, dan timestamp database. Penyimpanan metadata menggunakan kolom tetap. Perubahan yang gagal atau tidak mengubah field audit tidak menghasilkan entri keberhasilan.

Nama organisasi dapat diubah oleh Admin melalui `/api/settings/organization`. Mata uang IDR dan zona waktu Asia/Jakarta ditampilkan sebagai nilai baca-saja. Penguncian transaksi Admin mencakup validasi ulang sesi serta audit atomik untuk perubahan nama. Runtime hanya mendapat UPDATE pada nama dan timestamp organisasi. Tabel audit dilindungi RLS. Runtime dapat membaca dan menambah metadata audit. Timestamp ditetapkan PostgreSQL. Anon dan authenticated tetap tanpa akses bisnis. [Autentikasi dan role](AUTHENTICATION.md) · [Database development](DATABASE.md)

Histori konfirmasi, posting, pembatalan, dan koreksi tetap memakai rekaman immutable dokumen serta movement. Tampilan audit WP-F01 mencakup tindakan administratif. Timeline lengkap perubahan master ditunda berdasarkan keputusan Project Manager. Login dan logout mengikuti histori sesi. Retensi audit lintas deployment juga menunggu kebijakan Project Manager.

## Verifikasi dan handoff

- Typecheck, lint, 93 tes otomatis dengan satu worker, build production, dan validasi schema Prisma lulus. Tujuh tes keamanan serta build API diverifikasi ulang setelah koreksi INSERT audit.
- Seluruh delapan migrasi SQL diterapkan pada PostgreSQL in-memory lokal. API dengan role runtime berhasil mengubah nama organisasi dan menulis satu event metadata. Mata uang tetap terlindungi dan akses Audit log terbatas untuk Manager.
- Chrome 158 memeriksa UI Audit log dan Pengaturan organisasi terhadap database lokal tersebut. Uji juga membuktikan rute audit ditolak untuk Admin. API, Prisma, PostgreSQL lokal, Vite, dan Chrome uji dihentikan.
- Stockify ERP development terverifikasi dengan TLS `verify-full` untuk koneksi admin dan runtime. Prisma menerapkan satu migrasi aditif, `20261210000700_security_audit`, melalui `migrate deploy`. `migrate status` akhir selaras dan checksum kedelapan migrasi cocok.
- API production-mode pada loopback memberi HTTP 200 untuk liveness dan readiness setelah deploy. Bukti terdahulu untuk cookie, CSRF/CORS, akun nonaktif, otorisasi mutasi, dan isolasi laporan/CSV tetap berlaku.
- `db:verify` lulus untuk RLS dan izin efektif. Runtime menerima izin baca dan append audit serta perubahan nama dan timestamp organisasi. PostgreSQL menolak UPDATE dan DELETE pada baris audit fixture dengan SQLSTATE `42501`. Katalog memastikan TRUNCATE tidak diberikan. `anon` dan `authenticated` tetap tanpa akses bisnis.
- Cloud menghasilkan enam event administratif untuk siklus akun, peran dan status, perubahan dan reset password. Sesi terdahulu dicabut dan password lama ditolak. Manager dapat membaca audit dan Admin ditolak. Proyeksi event hanya berisi metadata yang diizinkan.
- Uji HTTP yang diotorisasi membuktikan perubahan nama organisasi, event auditnya, dan penolakan perubahan IDR serta zona waktu. Transaksi fixture di-rollback. Nama dan timestamp asli tetap utuh. Chrome lokal yang memakai Supabase development memverifikasi Audit log Manager, Pengaturan organisasi Admin, dan penolakan rute audit untuk Admin.
- Cleanup akhir menghapus enam event audit, lima sesi, dan tiga akun fixture. Residual nol dan fingerprint seluruh 23 tabel baseline cocok. Listener API, Prisma, Vite, dan Chrome uji dihentikan.
- `npm audit` pada lockfile workspace melaporkan nol temuan, termasuk nol high/critical. Pemindaian berkas kandidat dan tiga berkas bundle web tidak menemukan kecocokan rahasia lokal atau material sertifikat. Riwayat Git berada di luar cakupan pemindaian.


WP-F02 dapat memakai skenario role/status/reset, proyeksi sensitif, perubahan konfigurasi, audit, dan alur persetujuan rilis sebagai masukan verifikasi. WP-G01 wajib memeriksa:

- HTTPS eksternal, HSTS aktual, dan konfigurasi ingress yang mengganti header forwarding sebelum meneruskan trafik.
- Header frontend dari hosting, termasuk CSP dengan `script-src 'self'`, `frame-ancestors 'none'`, sumber CSS yang sesuai dengan styling aplikasi, dan `connect-src` yang hanya mencakup origin yang digunakan.
- Topologi cookie same-site, atribut cookie, CORS, CSRF, flow dashboard, dan file unduhan di browser melalui domain deployment.
- Keanggotaan role, target database, izin efektif, Data API Supabase dan pemisahan rahasia deployment. Gunakan data sintetis dan akun demonstrasi berhak minimum. Akses Admin tetap privat.
- Pembatasan ingress dan penyimpanan state abuse yang sesuai bila ada beberapa instans atau proses ephemeral. Verifikasi rollout, pemulihan, dan pemantauan sebelum public GO.

Peringatan deprekasi `pg` dipertahankan sebagai utang teknis terpisah dari temuan dependensi keamanan. Kandidat ini dibatasi pada portofolio dan membutuhkan keputusan public GO Project Manager.

## Jurnal Belajar Bagian 3

- Threat modeling membedakan kegagalan yang terlihat di kode, penguatan HTTP, dan risiko yang bergantung pada topologi hosting.
- Validasi production memastikan origin, TLS database, peran kredensial, dan daftar proxy diperiksa sebelum listener menerima trafik bisnis.
- CSP API, HSTS, CORS, dan CSRF bekerja pada boundary masing-masing. Header frontend harus dibuktikan pada domain hosting.
- Proxy yang dipercaya menentukan alamat yang dipakai limiter. State per instans membatasi apa yang bisa dibuktikan secara lokal.
- Audit atomik memakai metadata bertipe sehingga tindakan keamanan bisa ditelusuri tanpa menyimpan nilai rahasia.
- Penilaian dependensi memakai advisori lockfile dan menilai dampak ke runtime. Pemeriksaan rahasia memeriksa konten kandidat serta hasil build dengan output yang difilter.
- Recovery P1001 dimulai dari pemeriksaan datasource efektif, TLS driver, DNS/TCP per alamat pooler, dan riwayat migrasi. Saat jalur pooler kembali merespons, workflow Prisma yang sama berhasil tanpa perubahan konfigurasi global. Jangkauan TCP berubah antarprobe. Penyebab persis kegagalan CLI sebelumnya belum terisolasi. [Referensi diagnosis koneksi migrasi](https://www.prisma.io/postgres/migration-cannot-reach-database)
