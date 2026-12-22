import { createClient } from '@supabase/supabase-js'

export type Cue = { id: string; room_id: string; sort_order: number; title: string; file_name: string; custom_url: string; playback_mode: 'video' | 'audio_only'; end_behavior: 'fade_clear' | 'hold_frame' | 'loop' | 'auto_next'; volume: number; fade_in_ms: number; fade_out_ms: number }
export type State = 'stopped' | 'playing' | 'paused' | 'ended'
export type Room = { room_id: string; media_base_url: string; folder_name: string; active_cue_id: string | null; playback_state: State; master_volume: number; is_muted: boolean; video_fit: 'contain' | 'cover'; command_version: number }
export type Tele = { cueId: string | null; currentTime: number; duration: number; playbackState: State; bufferedPct: number; error: string }

const isValidSupabaseConfig = (url: string, key: string) => {
  if (!key || !/^https?:\/\//i.test(url)) return false
  try {
    const parsed = new URL(url)
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !!parsed.hostname
  } catch {
    return false
  }
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''
const savedSupabaseConfigKey = 'fragmen-media:supabase-config'
type SupabaseConfig = { url: string; anonKey: string }

function isSupabaseConfig(value: unknown): value is SupabaseConfig {
  return typeof value === 'object'
    && value !== null
    && 'url' in value
    && 'anonKey' in value
    && typeof value.url === 'string'
    && typeof value.anonKey === 'string'
}

function readSavedSupabaseConfig(): SupabaseConfig | null {
  const saved = localStorage.getItem(savedSupabaseConfigKey)
  if (!saved) return null
  try {
    const config: unknown = JSON.parse(saved)
    if (!isSupabaseConfig(config)) return null
    return isValidSupabaseConfig(config.url, config.anonKey) ? config : null
  } catch {
    return null
  }
}

const environmentSupabaseConfig = isValidSupabaseConfig(supabaseUrl, supabaseAnonKey)
  ? { url: supabaseUrl, anonKey: supabaseAnonKey }
  : null
export const isSupabaseConfiguredFromEnv = environmentSupabaseConfig !== null
const supabaseConfig = environmentSupabaseConfig ?? readSavedSupabaseConfig()
export const supabase = supabaseConfig
  ? createClient(supabaseConfig.url, supabaseConfig.anonKey)
  : null
export const isSupabaseConfigured = supabase !== null

export function saveSupabaseConfig(url: string, anonKey: string) {
  const config = { url: url.trim(), anonKey: anonKey.trim() }
  if (!isValidSupabaseConfig(config.url, config.anonKey)) {
    throw new Error('URL Supabase harus diawali http:// atau https:// dan anon/publishable key tidak boleh kosong.')
  }
  localStorage.setItem(savedSupabaseConfigKey, JSON.stringify(config))
  location.reload()
}

export const roomId = new URLSearchParams(location.search).get('room') || 'fragmen-natal'
const localDataKey = `fragmen-media:${roomId}`
const localEventKey = `${localDataKey}:event`
const localChannelName = `fragmen-media:${roomId}`

type LocalData = { room: Room; cues: Cue[] }
const defaultCueDefinitions: Array<[string, Cue['playback_mode']]> = [
  ['Narasi (Adakah Tempat Baginya)', 'audio_only'],
  ['Keluarga Menuju Ke Kota', 'video'],
  ['Jamur Inn (Libur Tlah Tiba)', 'video'],
  ['Apolos Menyambut di Jamur Inn', 'video'],
  ['Maria Yusuf Berjalan', 'video'],
  ['Narasi 2', 'audio_only'],
  ['Lobi Jamur Inn', 'video'],
  ['Rumah Si Miskin', 'video'],
  ['Ketuk Rumah Si Miskin', 'audio_only'],
  ['Bel Rumah Si Kaya', 'audio_only'],
  ['Telp Keluar Mama', 'audio_only'],
  ['Telp Masuk Boss Erwin', 'audio_only'],
  ['Telp Keluar Rini', 'audio_only'],
  ['Bel Rumah Si Kaya', 'audio_only'],
  ['Narasi (Adakah Tempat Baginya)', 'audio_only'],
  ['Tok Tok Tok', 'audio_only'],
]
const defaultCues: Cue[] = defaultCueDefinitions.map(([title, playback_mode], index) => {
  const sort_order = index + 1
  const fileTitle = sort_order === 4 ? 'Apolos menyambut di Jamur Inn' : title
  return {
    id: `cue-${sort_order}`,
    room_id: roomId,
    sort_order,
    title,
    file_name: `${sort_order}. ${fileTitle}.mp4`,
    custom_url: '',
    playback_mode,
    end_behavior: 'fade_clear',
    volume: 100,
    fade_in_ms: 300,
    fade_out_ms: 600,
  }
})

function createLocalData(): LocalData {
  return {
    room: {
      room_id: roomId,
      media_base_url: 'http://127.0.0.1:8787',
      folder_name: 'Materi Mulmed Fragmen Malam Natal',
      active_cue_id: null,
      playback_state: 'stopped',
      master_volume: 100,
      is_muted: false,
      video_fit: 'contain',
      command_version: 0,
    },
    cues: defaultCues,
  }
}

function readLocalData(): LocalData {
  const stored = localStorage.getItem(localDataKey)
  if (!stored) {
    const initialData = createLocalData()
    localStorage.setItem(localDataKey, JSON.stringify(initialData))
    return initialData
  }
  return JSON.parse(stored) as LocalData
}

function writeLocalData(data: LocalData) {
  localStorage.setItem(localDataKey, JSON.stringify(data))
}

export const mediaUrl = (r: Room, c: Cue) => c.custom_url || [r.media_base_url.replace(/\/+$/, ''), encodeURIComponent(r.folder_name), encodeURIComponent(c.file_name)].join('/')

export async function load() {
  if (!supabase) {
    return readLocalData()
  }
  const [r, c] = await Promise.all([
    supabase.from('media_rooms').select().eq('room_id', roomId).single(),
    supabase.from('media_cues').select().eq('room_id', roomId).order('sort_order'),
  ])
  if (r.error || c.error) throw new Error((r.error || c.error)!.message)
  return { room: r.data as Room, cues: c.data as Cue[] }
}

export async function updateRoom(patch: Partial<Room>, expectedCommandVersion?: number) {
  if (supabase) {
    let query = supabase.from('media_rooms').update(patch).eq('room_id', roomId)
    if (expectedCommandVersion !== undefined) query = query.eq('command_version', expectedCommandVersion)
    const { error } = await query
    if (error) throw new Error(error.message)
    return
  }
  const data = readLocalData()
  if (expectedCommandVersion !== undefined && data.room.command_version !== expectedCommandVersion) return
  data.room = { ...data.room, ...patch }
  writeLocalData(data)
}

export async function updateCue(id: string, patch: Partial<Cue>) {
  if (supabase) {
    const { error } = await supabase.from('media_cues').update(patch).eq('id', id)
    if (error) throw new Error(error.message)
    return
  }
  const data = readLocalData()
  data.cues = data.cues.map(cue => cue.id === id ? { ...cue, ...patch } : cue)
  writeLocalData(data)
}

export function connect(events: Record<string, (p: any) => void>, onData: () => void, onStatus: (s: string) => void) {
  if (!supabase) {
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(localChannelName)
    const dispatch = (message: { event: string; payload: unknown }) => events[message.event]?.(message.payload)
    if (channel) channel.onmessage = event => dispatch(event.data)
    const onStorage = (event: StorageEvent) => {
      if (event.key === localDataKey && event.newValue) onData()
      if (!channel && event.key === localEventKey && event.newValue) dispatch(JSON.parse(event.newValue))
    }
    window.addEventListener('storage', onStorage)
    onStatus('Local mode')
    onData()
    return {
      send: (event: string, payload: object = {}) => {
        const message = { event, payload, sentAt: Date.now() }
        if (channel) channel.postMessage(message)
        else localStorage.setItem(localEventKey, JSON.stringify(message))
      },
      close: () => {
        window.removeEventListener('storage', onStorage)
        channel?.close()
      },
    }
  }

  const ch = supabase.channel(`media-room:${roomId}`)
  Object.entries(events).forEach(([event, fn]) => ch.on('broadcast', { event }, m => fn(m.payload)))
  for (const table of ['media_rooms', 'media_cues']) ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `room_id=eq.${roomId}` }, onData)
  ch.subscribe(s => { onStatus(s === 'SUBSCRIBED' ? 'Connected' : s === 'CLOSED' ? 'Offline' : 'Reconnecting'); if (s === 'SUBSCRIBED') onData() })
  return { send: (event: string, payload: object = {}) => { void ch.send({ type: 'broadcast', event, payload }) }, close: () => { void supabase.removeChannel(ch) } }
}
