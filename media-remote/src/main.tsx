import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Pause, Play, RotateCcw, Settings, SkipBack, SkipForward, Square, Volume2, VolumeX } from 'lucide-react'
import { connect, isSupabaseConfigured, isSupabaseConfiguredFromEnv, load, roomId, saveSupabaseConfig, updateCue, updateRoom, type Cue, type Room, type Tele } from './lib'
import './index.css'

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const ENDS = { fade_clear: 'CLEAR', hold_frame: 'HOLD', loop: 'LOOP', auto_next: 'NEXT' } as const

function SupabaseSetupForm() {
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  const [error, setError] = useState('')

  return <form className="space-y-2 border-b border-white/10 pb-2" onSubmit={e => {
    e.preventDefault()
    try { saveSupabaseConfig(url, key) }
    catch (e) { setError((e as Error).message) }
  }}>
    <p>Hubungkan ke Supabase menggunakan URL project dan anon/publishable key. Jangan gunakan service_role key.</p>
    <label className="block">Supabase URL<input type="url" required value={url} onChange={e => setUrl(e.target.value)} placeholder="https://project-ref.supabase.co" /></label>
    <label className="block">Anon/Publishable Key<input type="password" required value={key} onChange={e => setKey(e.target.value)} autoComplete="new-password" /></label>
    {error && <p role="alert" className="text-[#E86F51]">{error}</p>}
    <button className="btn w-full" type="submit">Simpan & Hubungkan</button>
  </form>
}

function App() {
  const [room, setRoom] = useState<Room>()
  const [cues, setCues] = useState<Cue[]>([])
  const [sel, setSel] = useState('cue-1')
  const [tele, setTele] = useState<Tele & { at: number }>()
  const [files, setFiles] = useState<Record<string, string>>({})
  const [status, setStatus] = useState('Reconnecting')
  const [error, setError] = useState('')
  const [open, setOpen] = useState(!isSupabaseConfigured)
  const [, setNow] = useState(0)
  const link = useRef<ReturnType<typeof connect>>(null)
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})

  useEffect(() => {
    const refresh = () => load().then(d => { setRoom(d.room); setCues(d.cues) }).catch(e => setError(e.message))
    link.current = connect({ telemetry_time: p => setTele({ ...p, at: Date.now() }), telemetry_files: setFiles }, refresh, setStatus)
    const t = setInterval(() => setNow(Date.now()), 1000)
    const down = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', down)
    return () => { clearInterval(t); window.removeEventListener('keydown', down); link.current?.close() }
  }, [])

  if (!room) return <main className="space-y-3 p-4">
    <p>{error || 'Memuat daftar cue…'}</p>
    {!isSupabaseConfiguredFromEnv && <SupabaseSetupForm />}
  </main>

  const save = async (patch: Partial<Room>) => {
    setRoom(r => r && { ...r, ...patch })
    try { await updateRoom(patch); setError('') }
    catch (e) { setError((e as Error).message) }
  }
  const saveCue = async (id: string, patch: Partial<Cue>) => {
    setCues(all => all.map(c => c.id === id ? { ...c, ...patch } : c))
    try { await updateCue(id, patch); setError('') }
    catch (e) { setError((e as Error).message) }
  }
  const command = (event: string, payload: object, patch: Partial<Room> = {}) => {
    const v = Date.now()
    link.current?.send(event, { ...payload, commandVersion: v })
    void save({ ...patch, command_version: v })
  }
  const index = cues.findIndex(c => c.id === room.active_cue_id)
  const active = cues[index]
  const live = tele && tele.cueId === active?.id ? tele : undefined
  const state = room.playback_state
  const fire = (c?: Cue) => { if (!c) return; setSel(c.id); command('cmd_play', { cueId: c.id, startTime: 0 }, { active_cue_id: c.id, playback_state: 'playing' }) }
  const toggle = () => {
    if (state === 'playing') command('cmd_pause', {}, { playback_state: 'paused' })
    else if (state === 'paused') command('cmd_resume', {}, { playback_state: 'playing' })
    else fire(cues.find(c => c.id === sel))
  }
  const stop = (fadeMs = active?.fade_out_ms ?? 600) => command('cmd_stop', { fadeMs }, { playback_state: 'stopped' })
  const volume = (master_volume: number, is_muted: boolean) => {
    link.current?.send('cmd_volume', { masterVolume: master_volume, isMuted: is_muted })
    void save({ master_volume, is_muted })
  }
  const move = (step: number) => {
    const i = Math.max(0, Math.min(cues.length - 1, cues.findIndex(c => c.id === sel) + step))
    setSel(cues[i].id); document.getElementById(cues[i].id)?.scrollIntoView({ block: 'nearest' })
  }
  keys.current = e => {
    const t = e.target as HTMLInputElement
    if ((t.tagName === 'INPUT' && t.type !== 'range') || t.tagName === 'SELECT' || e.repeat || e.ctrlKey || e.metaKey) return
    const map: Record<string, () => void> = { ArrowUp: () => move(-1), ArrowDown: () => move(1), Enter: () => fire(cues.find(c => c.id === sel)), ' ': toggle, Escape: () => stop(), m: () => volume(room.master_volume, !room.is_muted), M: () => volume(room.master_volume, !room.is_muted) }
    if (map[e.key]) { e.preventDefault(); map[e.key]() }
  }
  const time = live?.currentTime ?? 0, total = live?.duration ?? 0, left = Math.max(0, total - time)
  const warn = state === 'playing' && total > 0 ? (left < 5 ? 'text-[#C43E4B] animate-pulse' : left < 10 ? 'text-[#D9A13B]' : '') : ''
  const online = !!tele && Date.now() - tele.at < 4000

  return <main className="mx-auto max-w-3xl">
    <div className="sticky top-0 z-10 border-b border-[#F5C76B]/40 bg-[#0B1A3C] p-3 space-y-2">
      <header className="flex items-center gap-2">
        <h1 className="title flex-1 text-[#F5C76B]">Fragmen Media Remote</h1>
        <button aria-label="Pengaturan" onClick={() => setOpen(!open)}><Settings size={18} /></button>
      </header>
      <p className="text-xs text-[#6AA6E8]">{status}, {online ? 'Display Active' : 'Display belum aktif'}, room {roomId}</p>
      {!isSupabaseConfigured && <button className="w-full rounded bg-[#F5C76B]/10 px-2 py-1 text-left text-xs text-[#F5C76B]" onClick={() => setOpen(true)}>Mode Lokal (Supabase belum dikonfigurasi) — klik untuk konfigurasi</button>}
      {(error || live?.error) && <p role="alert" className="text-xs text-[#E86F51]">{error || live?.error}</p>}
      {open && <div className="space-y-2 bg-[#112A58] p-2 text-xs">
        {!isSupabaseConfiguredFromEnv && <SupabaseSetupForm />}
        <label className="block">Media Base URL<input key={room.media_base_url} list="bases" defaultValue={room.media_base_url} onBlur={e => save({ media_base_url: e.target.value.trim() })} /></label>
        <datalist id="bases"><option value="http://127.0.0.1:8787" /><option value="/media" /></datalist>
        <label className="block">Folder Name<input key={room.folder_name} defaultValue={room.folder_name} onBlur={e => save({ folder_name: e.target.value })} /></label>
        <label className="block">Video Fit<select value={room.video_fit} onChange={e => save({ video_fit: e.target.value as Room['video_fit'] })}><option value="contain">Contain</option><option value="cover">Cover</option></select></label>
        <button className="btn w-full" onClick={() => link.current?.send('cmd_check_files')}>Cek Semua File di Display</button>
      </div>}
      <p className="truncate text-sm"><b className={state === 'playing' ? 'text-[#F5C76B]' : ''}>{state.toUpperCase()}</b> {active && <>[{active.playback_mode === 'video' ? 'VIDEO' : 'AUDIO ONLY'}] {active.title}</>}</p>
      <div className="flex items-baseline justify-between"><span className="text-3xl">{clock(time)}</span><span>{clock(total)}</span><span className={`text-3xl ${warn}`}>-{clock(left)}</span></div>
      <input type="range" aria-label="Seek" max={total || 1} step={0.1} value={time} disabled={!live || !total} onChange={e => { const s = +e.target.value; setTele({ ...live!, currentTime: s }); command('cmd_seek', { timeSec: s }) }} />
      <div className="grid grid-cols-5 gap-1">
        <button className="btn" aria-label="Prev" onClick={() => fire(cues[index - 1])}><SkipBack /></button>
        <button className="btn !bg-[#F5C76B] !text-[#060D21]" aria-label="Play atau Pause" onClick={toggle}>{state === 'playing' ? <Pause /> : <Play />}</button>
        <button className="btn !bg-[#C43E4B]" onClick={() => stop()}><Square size={16} /> Stop</button>
        <button className="btn" aria-label="Restart" onClick={() => fire(active)}><RotateCcw /></button>
        <button className="btn" aria-label="Next" onClick={() => fire(cues[index + 1])}><SkipForward /></button>
      </div>
      <div className="flex items-center gap-2">
        <button aria-label="Mute" onClick={() => volume(room.master_volume, !room.is_muted)}>{room.is_muted ? <VolumeX className="text-[#C43E4B]" /> : <Volume2 />}</button>
        <input type="range" aria-label="Master volume" max={100} value={room.master_volume} onChange={e => volume(+e.target.value, room.is_muted)} />
        <span className="w-10 text-xs">{room.master_volume}%</span>
        <button className="btn text-xs whitespace-nowrap" onClick={() => stop(1500)}>Fade out 1.5s</button>
      </div>
    </div>
    <ol>{cues.map((c, i) => <li key={c.id} id={c.id} onClick={() => setSel(c.id)} onDoubleClick={() => fire(c)}
      className={`flex items-center gap-2 border-b border-white/10 px-2 py-1.5 ${c.id === active?.id && state === 'playing' ? 'bg-[#C43E4B]/30 border-l-4 !border-l-[#F5C76B]' : c.id === sel ? 'bg-[#112A58]' : ''}`}>
      <span className="w-5 text-right text-xs">{i + 1}</span>
      <span title={files[c.id] ?? 'belum dicek'} className={`size-2 rounded-full ${files[c.id] === 'ready' ? 'bg-green-500' : files[c.id] ? 'bg-red-500' : 'bg-gray-500'}`} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{c.title} {index >= 0 && i === index + 1 && <span className="text-[10px] text-[#6AA6E8]">NEXT UP</span>}</p>
        <p className="truncate text-[10px] opacity-60">{c.file_name}</p>
      </div>
      <button className="pill" onClick={e => { e.stopPropagation(); void saveCue(c.id, { playback_mode: c.playback_mode === 'video' ? 'audio_only' : 'video' }) }}>{c.playback_mode === 'video' ? 'VID' : 'AUD'}</button>
      <button className="pill" title="Ganti perilaku akhir" onClick={e => { e.stopPropagation(); const k = Object.keys(ENDS) as Cue['end_behavior'][]; void saveCue(c.id, { end_behavior: k[(k.indexOf(c.end_behavior) + 1) % 4] }) }}>{ENDS[c.end_behavior]}</button>
      <span className="text-[10px]">{c.volume}%</span>
      <button className="btn" aria-label={`Play ${c.title}`} onClick={e => { e.stopPropagation(); fire(c) }}><Play size={14} /></button>
    </li>)}</ol>
  </main>
}
createRoot(document.getElementById('root')!).render(<App />)
