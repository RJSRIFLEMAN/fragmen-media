# Pasang
1. Supabase (proyek yang sama): SQL Editor, jalankan `supabase/media_schema.sql`. Tabel Lower Third tidak disentuh.
2. PC OBS: taruh `serve-media.py` dan `mulai-server-media.bat` di folder INDUK dari `Materi Mulmed Fragmen Malam Natal`, klik ganda .bat (butuh Python 3), buka http://127.0.0.1:8787/health. Biarkan jendelanya terbuka. Server hanya melayani folder bernama persis itu.
3. Vercel: buat 2 proyek. Root Directory `media-remote` / `media-display`, preset Vite, Build `npm run build`, Output `dist`, env `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
4. OBS: Browser Source = URL Display, 1920×1080, centang Control audio via OBS, matikan "Shutdown source when not visible". Docks > Custom Browser Docks = URL Remote.

Remote di HP boleh dipakai; file tetap diputar oleh Display di PC OBS. Jika browser biasa meminta izin akses jaringan lokal, izinkan.

# Belum termasuk
Tambah/edit/hapus/urutkan cue (sementara lewat Table Editor Supabase), export/import/reset JSON, mode tanpa Supabase, pilih folder lokal.
