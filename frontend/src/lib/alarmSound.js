// Short two-tone alarm with the Web Audio API (no sound file to load).
// Browsers only allow audio after the user has clicked once on the page, so the context
// is unlocked on the first pointer event.

let ctx = null

function context() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return null
    ctx = new AudioCtx()
  }
  return ctx
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => context()?.resume(), { once: true })
}

export function isMuted() {
  return localStorage.getItem('petrosense_muted') === 'true'
}

export function setMuted(muted) {
  localStorage.setItem('petrosense_muted', String(muted))
}

export function playAlarm() {
  if (isMuted()) return
  const ac = context()
  if (!ac || ac.state !== 'running') return
  const start = ac.currentTime
  for (let i = 0; i < 3; i++) {
    for (const [offset, freq] of [[0, 880], [0.18, 660]]) {
      const t = start + i * 0.4 + offset
      const osc = ac.createOscillator()
      const gain = ac.createGain()
      osc.type = 'square'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
      osc.connect(gain).connect(ac.destination)
      osc.start(t)
      osc.stop(t + 0.17)
    }
  }
}
