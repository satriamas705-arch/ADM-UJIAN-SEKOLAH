# Panduan Deployment ADM Ujian Sekolah (Supabase + Vercel)

## Perubahan dalam versi ini
- Login email/password melalui Supabase Auth.
- Data utama (settings, rooms, students, schedules, journals, handovers) disimpan dalam `public.app_state.payload` (JSONB).
- Auto-save diarahkan ke Supabase, bukan filesystem lokal Express.
- Backup JSON dan SQL yang diunduh dari aplikasi tetap tersedia.
- Snapshot sementara disimpan di browser admin (localStorage), bukan sebagai cadangan cloud permanen. Simpan juga backup JSON di komputer/Drive sekolah.
- Frontend dibangun dengan Vite untuk deployment Vercel.

## Environment Variables di Vercel
Tambahkan pada Project Settings > Environment Variables:

- `VITE_SUPABASE_URL` = Project URL lengkap dari Supabase (format `https://<project-ref>.supabase.co`).
- `VITE_SUPABASE_ANON_KEY` = Publishable Key Supabase (`sb_publishable_...`).

Setelah mengubah environment variables, lakukan Redeploy.

## Persiapan Supabase
1. Pastikan akun admin sudah dibuat di Authentication > Users.
2. Pastikan pendaftaran publik dimatikan (disable signups).
3. Pastikan tabel `public.app_state` memiliki kolom `id smallint`, `owner_id uuid`, `payload jsonb`, `updated_at timestamptz`.
4. Pastikan baris `id=1` memiliki `owner_id` yang sama persis dengan User UID admin.
5. Pastikan RLS aktif dan policy SELECT serta UPDATE hanya mengizinkan `auth.uid() = owner_id`.

Jika perlu mengoreksi owner_id, jalankan hanya setelah memastikan UUID admin yang benar:

```sql
UPDATE public.app_state
SET owner_id = 'UUID-ADMIN-YANG-BENAR'
WHERE id = 1;
```

## Deploy ke Vercel
1. Push seluruh isi folder proyek ini ke repository GitHub yang terhubung ke Vercel.
2. Di Vercel, pilih Add New > Project lalu impor repository tersebut.
3. Framework Preset: Vite. Build Command: `npm run build`. Output Directory: `dist`.
4. Isi dua environment variables di atas.
5. Klik Deploy.

## Penting sebelum mulai memakai
- Buat Backup JSON dari aplikasi lama sebelum migrasi. File ZIP sumber tidak menyertakan data runtime `local-db` dari VPS.
- Login ke versi Vercel, lalu gunakan menu Restore JSON / SQL untuk memulihkan backup lama. Setelah restore, tunggu proses auto-save selesai.
- Uji dengan menambah satu data uji, refresh halaman, lalu pastikan perubahan tetap ada.
- Jangan menghapus aplikasi lama sampai uji pemulihan dan penyimpanan berhasil.

## Pengembangan lokal
```bash
npm install
cp .env.example .env.local
# Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY pada .env.local
npm run dev
```
