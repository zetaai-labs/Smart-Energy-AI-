import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, LogIn, LogOut, Menu, Search, Tv, Volume2, VolumeX } from 'lucide-react'
import { StatusDot } from '../components/ui'
import { plantHealth } from '../data/derive'
import { timeAgo } from '../features/alerts/timeFormat'
import { isMuted, setMuted } from '../lib/alarmSound'
import { USE_MOCKS } from '../lib/api'
import { severityOf } from '../lib/severity'
import { useAlertStore } from '../store/alerts'
import { useLive, useUi } from '../store/live'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

// Closes a popover when the user clicks outside it or presses Escape
function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return { open, setOpen, ref }
}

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
    <span className="hidden items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-medium text-slate-600 ring-1 ring-slate-200 xl:flex" title="Data source (change it in Demo Mode)">
      <StatusDot status={status} />
      {label}
    </span>
  )
}

function Notifications() {
  const { open, setOpen, ref } = usePopover()
  const alerts = useAlertStore((s) => s.alerts)
  const navigate = useNavigate()
  const active = alerts.filter((a) => a.status !== 'resolved')
  const unread = alerts.filter((a) => a.status === 'open').length
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className="btn-icon" aria-label="Notifications" title="Notifications">
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#F3F4F9]">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="glass absolute right-0 top-12 z-50 w-[min(92vw,360px)] rounded-[20px] p-2 shadow-xl">
          <div className="flex items-center justify-between px-3 py-2">
            <p className="text-sm font-semibold text-slate-900">Notifications</p>
            <span className="text-xs text-slate-500">{unread} new</span>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {!active.length && <p className="px-3 py-6 text-center text-sm text-slate-500">You're all caught up.</p>}
            {active.slice(0, 8).map((a) => {
              const sev = severityOf(a.severity)
              return (
                <button
                  key={a.id}
                  onClick={() => {
                    setOpen(false)
                    navigate(`/alerts?alert=${a.id}`)
                  }}
                  className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-slate-50"
                >
                  <span className="bubble h-8 w-8 text-[10px] font-bold" style={{ background: `${sev.color}1a`, color: sev.color }}>{a.asset_id}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{a.title}</span>
                    <span className="block truncate text-xs text-slate-500">{a.message}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400">{timeAgo(a.created_at)}</span>
                </button>
              )
            })}
          </div>
          <button onClick={() => { setOpen(false); navigate('/alerts') }} className="btn btn-accent mt-1 w-full">View all alerts</button>
        </div>
      )}
    </div>
  )
}

function Profile() {
  const { open, setOpen, ref } = usePopover()
  const navigate = useNavigate()
  const user = localStorage.getItem('petrosense_user')
  const role = localStorage.getItem('petrosense_role') || (user ? 'operator' : 'guest')
  const name = user || 'Guest'
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2.5 rounded-full bg-white py-1 pl-1 pr-3 ring-1 ring-slate-200 hover:bg-slate-50">
        <span className="bubble h-8 w-8 bg-indigo-500 text-xs font-bold text-white">{initials || 'G'}</span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-[120px] truncate text-sm font-semibold text-slate-900">{name}</span>
          <span className="block text-[11px] capitalize text-slate-500">{role}</span>
        </span>
        <ChevronDown size={14} className="text-slate-400" />
      </button>
      {open && (
        <div className="glass absolute right-0 top-12 z-50 w-56 rounded-[20px] p-2 shadow-xl">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
            <p className="text-xs capitalize text-slate-500">{role}</p>
          </div>
          {user ? (
            <button
              onClick={() => {
                localStorage.removeItem('petrosense_token')
                localStorage.removeItem('petrosense_user')
                localStorage.removeItem('petrosense_role')
                navigate('/')
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"
            >
              <LogOut size={15} /> Sign out
            </button>
          ) : (
            <button onClick={() => navigate('/')} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <LogIn size={15} /> Sign in
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function TopBar() {
  const setCommandOpen = useUi((s) => s.setCommandOpen)
  const setSidebarOpen = useUi((s) => s.setSidebarOpen)
  const setTvMode = useUi((s) => s.setTvMode)
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const health = plantHealth(assets, latest)
  const [muted, setMutedState] = useState(isMuted)
  const user = localStorage.getItem('petrosense_user')
  const today = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <header className="sticky top-0 z-20 flex h-20 items-center gap-3 bg-[#F3F4F9] px-4 md:px-6">
      <button className="btn-icon lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
        <Menu size={18} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg font-bold text-slate-900">{greeting()}{user ? `, ${user.split(/[\s@]/)[0]}` : ''}</p>
        <p className="hidden truncate text-xs text-slate-500 sm:block">{today}{health != null && <> · plant health <span className="font-semibold" style={{ color: health >= 85 ? '#12B886' : health >= 65 ? '#F59F00' : '#FA5252' }}>{health}</span></>}</p>
      </div>

      <button
        onClick={() => setCommandOpen(true)}
        className="hidden w-72 items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm text-slate-400 ring-1 ring-slate-200 hover:ring-indigo-300 md:flex"
      >
        <Search size={16} /> <span className="flex-1 text-left">Search assets, pages…</span>
        <kbd className="rounded-md bg-slate-100 px-1.5 text-[10px] font-semibold text-slate-500">Ctrl K</kbd>
      </button>
      <button onClick={() => setCommandOpen(true)} className="btn-icon md:hidden" aria-label="Search">
        <Search size={18} />
      </button>

      <SourceIndicator />
      <button
        onClick={() => {
          setMuted(!muted)
          setMutedState(!muted)
        }}
        className="btn-icon"
        title={muted ? 'Alarm sound off' : 'Alarm sound on'}
        aria-label="Toggle alarm sound"
      >
        {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      <button onClick={() => setTvMode(true)} className="btn-icon hidden sm:inline-flex" title="TV / Wall mode" aria-label="TV mode">
        <Tv size={18} />
      </button>
      <Notifications />
      <Profile />
    </header>
  )
}
