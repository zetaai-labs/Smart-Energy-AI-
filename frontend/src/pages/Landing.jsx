import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, LogIn } from 'lucide-react'
import { toast } from 'sonner'
import Logo from '../layout/Logo'
import { API_URL } from '../lib/api'
import { usingMocks } from '../lib/dataMode'

const TAGLINE = 'AI that watches every pump, pipe and kilowatt, and tells you what to do next.'

// Drifting particles joined by faint lines (canvas, ~70 points)
function Particles() {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    let w
    let h
    let raf
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const pts = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.0006, vy: (Math.random() - 0.5) * 0.0006, r: Math.random() * 1.6 + 0.4 }))
    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      for (const p of pts) {
        p.x = (p.x + p.vx + 1) % 1
        p.y = (p.y + p.vy + 1) % 1
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j]
          const dx = (a.x - b.x) * w
          const dy = (a.y - b.y) * h
          const d = Math.hypot(dx, dy)
          if (d < 120) {
            ctx.strokeStyle = `rgba(34,211,238,${0.12 * (1 - d / 120)})`
            ctx.beginPath()
            ctx.moveTo(a.x * w, a.y * h)
            ctx.lineTo(b.x * w, b.y * h)
            ctx.stroke()
          }
        }
        ctx.fillStyle = 'rgba(125,211,252,0.7)'
        ctx.beginPath()
        ctx.arc(a.x * w, a.y * h, a.r, 0, Math.PI * 2)
        ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    resize()
    draw()
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />
}

function Typing({ text }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (n >= text.length) return
    const t = setTimeout(() => setN(n + 1), 28)
    return () => clearTimeout(t)
  }, [n, text])
  return (
    <span>
      {text.slice(0, n)}
      <span className="caret ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] bg-cyan" />
    </span>
  )
}

function LoginForm({ onDone }) {
  const [email, setEmail] = useState('demo@petrosense.ai')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (usingMocks()) {
      onDone()
      return
    }
    setBusy(true)
    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username: email, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Login failed')
      localStorage.setItem('petrosense_token', data.access_token)
      localStorage.setItem('petrosense_user', data.full_name || data.email)
      toast.success(`Welcome, ${data.full_name || data.email}`)
      onDone()
    } catch (err) {
      toast.error(err.message === 'Failed to fetch' ? 'Backend not reachable' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="glass mt-6 w-full max-w-sm space-y-3 rounded-2xl p-5 text-left">
      <label className="block text-xs text-slate-400">
        Email
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required autoComplete="username"
          className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-cyan/60" />
      </label>
      <label className="block text-xs text-slate-400">
        Password
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required autoComplete="current-password"
          className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-cyan/60" />
      </label>
      <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan py-2 text-sm font-semibold text-[#070B14] disabled:opacity-60">
        <LogIn size={15} /> {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}

export default function Landing() {
  const navigate = useNavigate()
  const [zooming, setZooming] = useState(false)
  const [showLogin, setShowLogin] = useState(false)
  const user = localStorage.getItem('petrosense_user')

  const enter = () => {
    setZooming(true)
    setTimeout(() => navigate('/command-center'), 650)
  }

  return (
    <div className="app-bg relative flex min-h-screen items-center justify-center overflow-hidden px-6">
      <Particles />
      <motion.div
        animate={zooming ? { scale: 2.4, opacity: 0, filter: 'blur(6px)' } : { scale: 1, opacity: 1 }}
        transition={{ duration: 0.65, ease: [0.4, 0, 0.2, 1] }}
        className="relative z-10 flex flex-col items-center text-center"
      >
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, ease: 'easeOut' }}>
          <Logo size={84} glow />
        </motion.div>
        <motion.h1
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.4 }}
          className="mt-6 font-display text-5xl font-bold tracking-tight text-white md:text-7xl"
        >
          Petro<span className="bg-gradient-to-r from-cyan to-blue bg-clip-text text-transparent">Sense</span> AI
        </motion.h1>
        <p className="mt-4 min-h-[3.5rem] max-w-xl text-base text-slate-300 md:text-lg">
          <Typing text={TAGLINE} />
        </p>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={enter}
            className="group flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan to-blue px-7 py-3.5 font-semibold text-[#070B14] shadow-[0_0_40px_rgba(34,211,238,0.45)] transition hover:scale-[1.03]"
          >
            Enter Control Room <ArrowRight size={18} className="transition group-hover:translate-x-1" />
          </button>
          {!user && (
            <button onClick={() => setShowLogin((v) => !v)} className="rounded-full border border-white/15 px-6 py-3.5 text-sm text-slate-200 hover:bg-white/5">
              Sign in
            </button>
          )}
        </motion.div>
        {user && <p className="mt-3 text-xs text-slate-500">Signed in as {user}</p>}
        {showLogin && <LoginForm onDone={enter} />}
        <div className="mt-12 grid grid-cols-3 gap-6 text-center text-xs text-slate-500 md:gap-12">
          {[['8', 'assets live'], ['< 3 s', 'fault to alert'], ['24/7', 'AI watch']].map(([v, l]) => (
            <div key={l}>
              <p className="font-mono text-xl text-slate-200">{v}</p>
              <p>{l}</p>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  )
}
