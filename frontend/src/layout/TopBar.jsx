import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Menu, Search, Tv, Volume2, VolumeX } from 'lucide-react'
import { StatusDot } from '../components/ui'
import { plantHealth } from '../data/derive'
import { isMuted, setMuted } from '../lib/alarmSound'
import { USE_MOCKS } from '../lib/api'
import { useLive, useUi } from '../store/live'
import { NAV } from './nav'

function SourceIndicator() {
  const source = useLive((s) => s.source)
  const ws = useLive((s) => s.wsConnected)
  const online = useLive((s) => s.backendOnline)
  let status = 'unknown'
  let label = 'Connecting…'
  if (source === 'backend') {
    status = ws ? 'ok' : 'medium'
    label = ws ? 'Live · backend' : online === false ? 'Backend offline' : 'Connecting stream…'
    if (online === false) status = 'critical'
  } else if (source === 'simulator') {
    status = 'low'
    label = USE_MOCKS ? 'Mock data' : online === false ? 'Simulator · backend offline' : 'Simulator'
  }
  return (
    <span className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-slate-300 sm:flex" title="Data source (change it in Demo Mode)">
      <StatusDot status={status} pulse={status === 'ok'} />
      {label}
    </span>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return <span className="hidden font-mono text-xs text-slate-400 tabular md:inline">{now.toLocaleTimeString([], { hour12: false })}</span>
}

export default function TopBar() {
  const { pathname } = useLocation()
  const page = NAV.find((n) => pathname.startsWith(n.to))
  const setCommandOpen = useUi((s) => s.setCommandOpen)
  const setSidebarOpen = useUi((s) => s.setSidebarOpen)
  const setTvMode = useUi((s) => s.setTvMode)
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const health = plantHealth(assets, latest)
  const [muted, setMutedState] = useState(isMuted)

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-white/[0.06] bg-[#070B14]/75 px-4 backdrop-blur-xl md:px-6">
      <button className="text-slate-300 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
        <Menu size={20} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-medium text-white">{page?.label ?? 'PetroSense AI'}</p>
        <p className="hidden truncate text-[11px] text-slate-500 sm:block">{page?.desc}</p>
      </div>

      <button
        onClick={() => setCommandOpen(true)}
        className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 md:flex"
      >
        <Search size={14} /> Search or run a command
        <kbd className="ml-4 rounded border border-white/10 px-1 font-mono text-[10px]">Ctrl K</kbd>
      </button>
      <button onClick={() => setCommandOpen(true)} className="rounded-lg p-2 text-slate-400 hover:bg-white/5 md:hidden" aria-label="Commands">
        <Search size={17} />
      </button>

      {health != null && (
        <span className="hidden items-center gap-1.5 text-xs text-slate-400 xl:flex">
          Plant health
          <span className="font-mono font-semibold" style={{ color: health >= 85 ? '#10B981' : health >= 65 ? '#F59E0B' : '#EF4444' }}>{health}</span>
        </span>
      )}
      <SourceIndicator />
      <Clock />
      <button
        onClick={() => {
          setMuted(!muted)
          setMutedState(!muted)
        }}
        className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-slate-200"
        title={muted ? 'Alarm sound off' : 'Alarm sound on'}
        aria-label="Toggle alarm sound"
      >
        {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
      </button>
      <button onClick={() => setTvMode(true)} className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-slate-200" title="TV / Wall mode" aria-label="TV mode">
        <Tv size={17} />
      </button>
    </header>
  )
}
