import { connect, isSupabaseConfigured, isSupabaseConfiguredFromEnv, load, mediaUrl, roomId, saveSupabaseConfig, updateRoom, type Cue, type Room, type State } from './lib'
let room: Room, cues: Cue[] = [], state: State = 'stopped', error = '', version = 0, started = false, cur = 0
const app = document.getElementById('app')!
if (!isSupabaseConfiguredFromEnv) {
  const setup = document.getElementById('supabase-setup') as HTMLFormElement
  const setupToggle = document.getElementById('supabase-setup-toggle') as HTMLButtonElement
  const urlInput = document.getElementById('supabase-url') as HTMLInputElement
  const keyInput = document.getElementById('supabase-key') as HTMLInputElement
  const errorMessage = document.getElementById('supabase-setup-error')!
  setup.hidden = isSupabaseConfigured
  setupToggle.hidden = !isSupabaseConfigured
  setupToggle.addEventListener('click', () => { setup.hidden = !setup.hidden })
  setup.addEventListener('submit', event => {
    event.preventDefault()
    errorMessage.textContent = ''
    try { saveSupabaseConfig(urlInput.value, keyInput.value) }
    catch (e) { errorMessage.textContent = (e as Error).message }
  })
}
const decks = [0, 1].map(() => {
  const el = document.createElement('video')
  el.playsInline = true; el.preload = 'auto'; app.append(el)
  return { el, id: '', k: 0, timer: 0 }
})
type Deck = typeof decks[number]
const cueOf = (id: string | null) => cues.find(c => c.id === id)
function paint(d: Deck) {
  const c = cueOf(d.id), video = c?.playback_mode === 'video'
  d.el.className = video ? 'video' : 'audio'
  d.el.style.objectFit = room.video_fit
  d.el.style.opacity = String(video ? d.k : 0)
  d.el.muted = room.is_muted
  d.el.volume = d.k * ((c?.volume ?? 100) / 100) * (room.master_volume / 100)
}
function ramp(d: Deck, to: number, ms: number, done?: () => void) {
  clearInterval(d.timer)
  const from = d.k, t0 = performance.now()
  d.timer = window.setInterval(() => {
    const p = Math.min(1, (performance.now() - t0) / Math.max(ms, 30))
    d.k = from + (to - from) * p; paint(d)
    if (p === 1) { clearInterval(d.timer); done?.() }
  }, 20)
}
const clear = (d: Deck, ms: number) => ramp(d, 0, ms, () => { d.el.pause(); d.el.removeAttribute('src'); d.el.load(); d.id = '' })
function setState(s: State, persist = false) {
  state = s
  if (persist) void updateRoom({ playback_state: s }, version).catch(e => { error = (e as Error).message; report() })
  report()
}
async function play(id: string, at = 0) {
  const c = cueOf(id); if (!c) return
  const old = decks[cur]; cur = 1 - cur; const d = decks[cur]
  clear(old, cueOf(old.id)?.fade_out_ms ?? 300)
  clearInterval(d.timer); d.id = id; d.k = 0; error = ''
  d.el.src = mediaUrl(room, c); d.el.loop = c.end_behavior === 'loop'; d.el.currentTime = at; paint(d)
  d.el.onended = () => {
    if (decks[cur] !== d) return
    if (c.end_behavior === 'auto_next') {
      const next = cues[cues.findIndex(x => x.id === id) + 1]
      if (next) {
        void updateRoom({ active_cue_id: next.id }).catch(e => { error = (e as Error).message; report() })
        void play(next.id); return
      }
    }
    if (c.end_behavior !== 'hold_frame') clear(d, c.fade_out_ms)
    setState('ended', true)
  }
  try { await d.el.play(); if (decks[cur] === d && d.id === id) { ramp(d, 1, c.fade_in_ms); setState('playing') } }
  catch (e) { if (d.id === id) { error = `Gagal memutar: ${(e as Error).name}`; setState('stopped', true) } }
}
function report() {
  const d = decks[cur], v = d.el, len = v.duration || 0
  link.send('telemetry_time', { cueId: d.id || room?.active_cue_id, currentTime: v.currentTime, duration: len, playbackState: state, bufferedPct: len && v.buffered.length ? v.buffered.end(v.buffered.length - 1) / len * 100 : 0, error })
}
const fresh = (v: number) => v >= version && ((version = v), true)
async function refresh() {
  try {
    const data = await load(); room = data.room; cues = data.cues; decks.forEach(paint)
    if (!started) {
      started = true; version = room.command_version
      if (room.playback_state === 'playing' && room.active_cue_id) void play(room.active_cue_id)
    }
  } catch (e) { error = (e as Error).message }
}
const link = connect({
  cmd_play: async p => { if (!fresh(p.commandVersion)) return; if (!cueOf(p.cueId)) await refresh(); void play(p.cueId, p.startTime) },
  cmd_pause: p => { if (fresh(p.commandVersion)) { decks[cur].el.pause(); setState('paused') } },
  cmd_resume: p => { if (fresh(p.commandVersion)) void decks[cur].el.play().then(() => { ramp(decks[cur], 1, 150); setState('playing') }) },
  cmd_stop: p => { if (fresh(p.commandVersion)) { decks.forEach(d => clear(d, p.fadeMs)); setState('stopped') } },
  cmd_seek: p => { if (fresh(p.commandVersion)) { decks[cur].el.currentTime = p.timeSec; report() } },
  cmd_volume: p => { room.master_volume = p.masterVolume; room.is_muted = p.isMuted; decks.forEach(paint) },
  cmd_check_files: async () => {
    await refresh()
    const list = await Promise.all(cues.map(async c => {
      try { const r = await fetch(mediaUrl(room, c), { method: 'HEAD', cache: 'no-store' }); return [c.id, r.ok ? 'ready' : r.status === 404 ? 'missing' : 'error'] }
      catch { return [c.id, 'error'] }
    }))
    link.send('telemetry_files', Object.fromEntries(list))
  },
}, refresh, s => { const el = document.getElementById('status')!; el.textContent = s; setTimeout(() => (el.style.opacity = '0'), 2000) })
let tick = 0
setInterval(() => { if (state === 'playing' || ++tick % 5 === 0) report() }, 300)
