import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { useUi } from '../store/live'
import { NAV, TV_INTERVAL_MS, TV_PAGES } from './nav'

// TV / Wall mode: full screen, no chrome, rotates pages every 20 s. Esc exits.
export default function TvMode() {
  const tv = useUi((s) => s.tvMode)
  const setTv = useUi((s) => s.setTvMode)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [left, setLeft] = useState(TV_INTERVAL_MS / 1000)

  useEffect(() => {
    if (!tv) return
    document.documentElement.requestFullscreen?.().catch(() => {})
    const onKey = (e) => e.key === 'Escape' && setTv(false)
    const onFs = () => !document.fullscreenElement && setTv(false)
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFs)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFs)
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
  }, [tv, setTv])

  useEffect(() => {
    if (!tv) return
    const started = Date.now()
    const id = setInterval(() => {
      const remaining = Math.ceil((TV_INTERVAL_MS - (Date.now() - started)) / 1000)
      if (remaining <= 0) {
        const i = TV_PAGES.indexOf(pathname)
        navigate(TV_PAGES[(i + 1) % TV_PAGES.length])
      } else setLeft(remaining)
    }, 250)
    return () => clearInterval(id)
  }, [tv, pathname, navigate])

  if (!tv) return null
  const page = NAV.find((n) => n.to === pathname)
  return (
    <div className="fixed right-4 top-4 z-[65] flex items-center gap-3 rounded-full border border-white/10 bg-black/60 py-1.5 pl-4 pr-1.5 text-xs text-slate-300 backdrop-blur-xl">
      <span className="h-2 w-2 rounded-full bg-critical blink" /> TV mode · {page?.label}
      <span className="font-mono text-slate-500">next in {left}s</span>
      <button onClick={() => setTv(false)} className="rounded-full p-1.5 hover:bg-white/10" aria-label="Exit TV mode">
        <X size={14} />
      </button>
    </div>
  )
}
