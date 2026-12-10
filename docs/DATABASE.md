# Fondasi database Stockify ERP

## Setup development oleh owner

1. Buat atau pilih **proyek Supabase development khusus Stockify ERP**. Gunakan Free jika tersedia dan kuotanya cukup. Cocokkan nama dan project ref di dashboard. Nonaktifkan Data API di API Settings karena MVP mengakses database bisnis melalui Express.
2. Di koneksi admin proyek itu, buat login runtime dengan SQL berikut. Tetapkan password unik melalui prompt interaktif `\password stockify_runtime` di klien `psql`. Perintah tersebut dapat dipakai dengan klien PostgreSQL saja dan tidak membutuhkan PostgreSQL server lokal. Gunakan koneksi psql sesuai tombol **Connect**, TLS `verify-full`, dan CA yang sesuai endpoint bila perlu. Untuk login admin di session pooler, gunakan username `postgres.<project-ref>`. Jika peran sudah ada, cocokkan atribut dan membership sebelum menggunakannya.

   ```sql
   CREATE ROLE stockify_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB
     NOCREATEROLE NOREPLICATION NOBYPASSRLS;
   ```

3. Isi file lokal `apps/api/.env` dari `apps/api/.env.example`. Simpan nilai hanya di file lokal atau secret store. Password di URI perlu percent-encoding bila mengandung karakter khusus. Hindari menempelkan URI ke chat, terminal, atau screenshot.
4. Cocokkan project ref dengan dashboard dan verifikasi koneksi admin secara read-only. Terapkan migrasi awal dan jalankan seed setelah owner mengotorisasi perubahan pada database development Stockify ERP.

| Variabel backend | Nilai yang diperlukan |
| --- | --- |
| `SUPABASE_PROJECT_REF` | Project ref dari dashboard proyek Stockify ERP |
| `DATABASE_URL` | URI untuk login `stockify_runtime`, dengan parameter `schema=stockify&sslmode=verify-full` |
| `DIRECT_URL` | URI admin `postgres` khusus untuk Prisma CLI, seed, dan pemeriksaan privilege. Parameter dasar sama seperti runtime. |

Kedua URI mengarah ke database `postgres` pada port `5432`. Gunakan direct host `db.<project-ref>.supabase.co` jika jaringan mendukungnya. Gunakan endpoint **Session pooler** dari dashboard jika direct tidak terjangkau, dengan username `stockify_runtime.<project-ref>` atau `postgres.<project-ref>`. Aplikasi memeriksa role, project ref, schema, dan TLS. Prisma CLI menerjemahkan opsi ke `sslmode=require&sslaccept=strict`. Jika endpoint memerlukan CA tambahan, unduh CA yang sesuai dan isi `sslrootcert` dengan path absolut yang di-encode dalam URI. Prisma CLI meneruskannya sebagai `sslcert`. Simpan file CA di lokasi lokal yang diabaikan Git, seperti `.cache/supabase/`. Opsi transaction pooler port `6543` berada di luar konfigurasi ini. [Koneksi Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Prisma dan PostgreSQL](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql)

Server dan verifikasi membaca `apps/api/.env` lewat Node. Prisma CLI memuat file yang sama dari lokasinya, dan proses seed mewarisi environment CLI. Pada deployment mendatang, sediakan hanya `DATABASE_URL` dan project ref ke proses API. Simpan `DIRECT_URL` di proses administrasi. Frontend hanya memakai URL HTTP API.

## Generate dan migrasi

Jalankan dari root di PowerShell.

```powershell
npm.cmd run db:validate -w @stockify/api
npm.cmd run db:generate -w @stockify/api
npm.cmd run db:migrate:dev -w @stockify/api -- --from-empty
```

Perintah ketiga mencetak SQL draft awal tanpa koneksi atau shadow database. Untuk perubahan berikutnya, gunakan `--from-schema` dengan path ke salinan schema Prisma dari checkpoint yang sudah diterapkan. Tinjau hasil diff dan masukkan SQL yang disetujui ke folder migrasi baru. Prisma schema diff tidak merepresentasikan custom SQL seperti RLS, grants, dan `CHECK`. Pertahankan SQL tersebut di riwayat migrasi. Terapkan hanya SQL yang ditinjau dengan `migrate deploy`. Tolak prompt reset bila nanti ada workflow berbeda yang memintanya. [Prisma Migrate v7](https://www.prisma.io/docs/orm/v7/prisma-migrate/getting-started)

Jalankan langkah berikut sesudah owner mengonfirmasi proyek, role, dan izin. `db:migrate:status` hanya membaca status. Pada proyek baru, terapkan migrasi setelah status awal diperiksa dan pastikan status akhir terbaru.

```powershell
npm.cmd run db:migrate:status -w @stockify/api
npm.cmd run db:migrate:deploy -w @stockify/api
npm.cmd run db:migrate:status -w @stockify/api
npm.cmd run db:seed -w @stockify/api
npm.cmd run db:seed -w @stockify/api
npm.cmd run db:verify -w @stockify/api
```

Seed pertama pada schema baru membuat satu organisasi demo dengan ID `1`, mata uang IDR, dan timezone `Asia/Jakarta`. Seed kedua melewati ID yang sudah ada tanpa menimpa perubahan organisasi. `db:verify` menilai privilege efektif dan status RLS melalui katalog PostgreSQL, lalu membaca data organisasi dengan login runtime. Pastikan juga Data API nonaktif dan `stockify` tidak ada di daftar schema yang diekspos pada dashboard.

## Integritas dan operasi API

- Tabel `stockify.organization` memakai primary key dan `CHECK (id = 1)` untuk membatasi jumlah organisasi hingga satu. Timestamp memakai `TIMESTAMPTZ`. Currency organisasi adalah IDR. Presisi nilai transaksi dan kuantitas ditetapkan sebelum modul transaksi diimplementasikan.
- Migrasi mencabut akses schema dan tabel dari `PUBLIC`, `anon`, dan `authenticated`. Login runtime memiliki `USAGE` pada schema dan `SELECT` pada tabel organisasi. RLS mengizinkan pembacaan hanya bagi role runtime di antara role aplikasi. Perubahan privilege pada work package berikutnya perlu disertai migrasi.
- `GET /api/health` tetap memeriksa proses. `GET /api/ready` membaca tabel organisasi melalui Prisma dan mengembalikan **200** saat berhasil, atau **503** dengan pesan generik ketika belum dikonfigurasi atau gagal. Adapter membatasi waktu koneksi dan query. Satu Prisma Client dipakai selama proses API.
- SIGINT dan SIGTERM menutup HTTP server lebih dulu, lalu memanggil disconnect Prisma. Proses keluar dengan kode error jika shutdown melewati 8 detik.

## Hasil verifikasi development

Pada 9 Desember 2026, verifikasi aktual menggunakan proyek `stockify-erp-dev` di Tokyo melalui Session pooler port `5432`. Login admin dan runtime lolos TLS `verify-full` dengan CA Supabase dari dashboard. Owner mengonfirmasi Data API telah dinonaktifkan.

- Status awal menunjukkan `20261209000100_initial_organization` masih pending. `migrate deploy` menerapkannya dan status akhir menunjukkan schema up to date.
- Seed pertama membuat satu organisasi. Seed kedua melewati baris yang sudah ada. Query aktual mengonfirmasi `Stockify ERP Demo`, ID `1`, `IDR`, dan `Asia/Jakarta`. Katalog PostgreSQL mengonfirmasi primary key dan `CHECK (id = 1)` telah divalidasi.
- `db:verify` lulus. RLS aktif. Role `anon` dan `authenticated` tidak memiliki akses bisnis. Role `stockify_runtime` memiliki akses baca organisasi tanpa hak tulis atau akses riwayat migrasi.
- API hasil build memberi HTTP 200 untuk `/api/health` dan dua pemeriksaan `/api/ready` pada satu proses dengan koneksi Supabase aktual. Handler SIGTERM diuji lewat event Node di Windows. Prisma disconnect selesai, proses keluar dengan kode 0, dan listener lokal tertutup.
- Verifikasi lokal mencakup `db:validate`, `db:generate`, SQL draft, typecheck, lint, production build, dan 22 tes lulus. Tes readiness lokal mencakup pemeriksaan tersimulasi serta koneksi TCP yang sengaja tidak merespons.

## Boundary WP-F01

Migrasi `20261210000700_security_audit` menambah audit administratif dengan RLS dan izin runtime baca/append pada kolom yang ditetapkan. Runtime dapat mengubah nama serta timestamp organisasi. Mata uang dan zona waktu tetap di luar izin UPDATE runtime. Verifikasi schema dan privilege melalui `db:verify` setelah deploy. [Handoff keamanan](SECURITY.md)
