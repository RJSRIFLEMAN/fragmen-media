create table if not exists media_rooms(
 room_id text primary key default 'fragmen-natal',
 media_base_url text not null default 'http://127.0.0.1:8787',
 folder_name text not null default 'Materi Mulmed Fragmen Malam Natal',
 active_cue_id text,
 playback_state text not null default 'stopped' check(playback_state in('stopped','playing','paused','ended')),
 master_volume int not null default 100 check(master_volume between 0 and 100),
 is_muted boolean not null default false,
 video_fit text not null default 'contain' check(video_fit in('contain','cover')),
 show_standby_overlay boolean not null default false,
 command_version bigint not null default 0,
 updated_at timestamptz not null default now());
create table if not exists media_cues(
 id text primary key,
 room_id text not null references media_rooms(room_id) on delete cascade,
 sort_order int not null, title text not null, file_name text not null,
 custom_url text not null default '',
 playback_mode text not null default 'video' check(playback_mode in('video','audio_only')),
 end_behavior text not null default 'fade_clear' check(end_behavior in('fade_clear','hold_frame','loop','auto_next')),
 volume int not null default 100 check(volume between 0 and 100),
 fade_in_ms int not null default 300, fade_out_ms int not null default 600,
 note text not null default '', updated_at timestamptz not null default now());
alter table media_cues replica identity full;
do $$ declare t text; begin
 foreach t in array array['media_rooms','media_cues'] loop
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t)
  then execute format('alter publication supabase_realtime add table public.%I',t); end if;
 end loop; end $$;
-- Akses anon terbuka untuk kedua tabel ini saja. Jika URL disebar ke publik,
-- ganti "to anon" menjadi "to authenticated" dan tambahkan login Supabase Auth.
alter table media_rooms enable row level security;
alter table media_cues enable row level security;
drop policy if exists media_rooms_anon on media_rooms;
create policy media_rooms_anon on media_rooms for all to anon using(true) with check(true);
drop policy if exists media_cues_anon on media_cues;
create policy media_cues_anon on media_cues for all to anon using(true) with check(true);
insert into media_rooms(room_id) values('fragmen-natal') on conflict do nothing;
insert into media_cues(id,room_id,sort_order,title,file_name,playback_mode,note)
select 'cue-'||n,'fragmen-natal',n,t,
 n||'. '||case when n=4 then 'Apolos menyambut di Jamur Inn' else t end||'.mp4',m,
 case when m='audio_only' then 'Cek saat gladi resik — klik pill VID/AUD jika file ini memiliki visual.' else '' end
from (values
(1,'Narasi (Adakah Tempat Baginya)','audio_only'),(2,'Keluarga Menuju Ke Kota','video'),
(3,'Jamur Inn (Libur Tlah Tiba)','video'),(4,'Apolos Menyambut di Jamur Inn','video'),
(5,'Maria Yusuf Berjalan','video'),(6,'Narasi 2','audio_only'),(7,'Lobi Jamur Inn','video'),
(8,'Rumah Si Miskin','video'),(9,'Ketuk Rumah Si Miskin','audio_only'),(10,'Bel Rumah Si Kaya','audio_only'),
(11,'Telp Keluar Mama','audio_only'),(12,'Telp Masuk Boss Erwin','audio_only'),(13,'Telp Keluar Rini','audio_only'),
(14,'Bel Rumah Si Kaya','audio_only'),(15,'Narasi (Adakah Tempat Baginya)','audio_only'),(16,'Tok Tok Tok','audio_only')
) v(n,t,m) on conflict(id) do nothing;
