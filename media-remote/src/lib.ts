import { createClient } from '@supabase/supabase-js'
export type Cue = { id: string; room_id: string; sort_order: number; title: string; file_name: string; custom_url: string; playback_mode: 'video' | 'audio_only'; end_behavior: 'fade_clear' | 'hold_frame' | 'loop' | 'auto_next'; volume: number; fade_in_ms: number; fade_out_ms: number }
export type State = 'stopped' | 'playing' | 'paused' | 'ended'
export type Room = { room_id: string; media_base_url: string; folder_name: string; active_cue_id: string | null; playback_state: State; master_volume: number; is_muted: boolean; video_fit: 'contain' | 'cover'; command_version: number }
export type Tele = { cueId: string | null; currentTime: number; duration: number; playbackState: State; bufferedPct: number; error: string }
export const roomId = new URLSearchParams(location.search).get('room') || 'fragmen-natal'
export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
export const mediaUrl = (r: Room, c: Cue) => c.custom_url || [r.media_base_url.replace(/\/+$/, ''), encodeURIComponent(r.folder_name), encodeURIComponent(c.file_name)].join('/')
export async function load() {
  const [r, c] = await Promise.all([
    db.from('media_rooms').select().eq('room_id', roomId).single(),
    db.from('media_cues').select().eq('room_id', roomId).order('sort_order'),
  ])
  if (r.error || c.error) throw new Error((r.error || c.error)!.message)
  return { room: r.data as Room, cues: c.data as Cue[] }
}
export function connect(events: Record<string, (p: any) => void>, onData: () => void, onStatus: (s: string) => void) {
  const ch = db.channel(`media-room:${roomId}`)
  Object.entries(events).forEach(([event, fn]) => ch.on('broadcast', { event }, m => fn(m.payload)))
  for (const table of ['media_rooms', 'media_cues']) ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `room_id=eq.${roomId}` }, onData)
  ch.subscribe(s => { onStatus(s === 'SUBSCRIBED' ? 'Connected' : s === 'CLOSED' ? 'Offline' : 'Reconnecting'); if (s === 'SUBSCRIBED') onData() })
  return { send: (event: string, payload: object = {}) => { void ch.send({ type: 'broadcast', event, payload }) }, close: () => { void db.removeChannel(ch) } }
}
