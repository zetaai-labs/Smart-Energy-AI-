import { NavLink } from 'react-router-dom'
import { X } from 'lucide-react'
import { useAlertStore } from '../store/alerts'
import { useUi } from '../store/live'
import Logo from './Logo'
import { NAV } from './nav'

export default function Sidebar() {
  const open = useUi((s) => s.sidebarOpen)
  const setOpen = useUi((s) => s.setSidebarOpen)
  const activeAlerts = useAlertStore((s) => s.alerts.filter((a) => a.status === 'open').length)

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-white/[0.06] bg-[#070B14]/95 backdrop-blur-xl transition-transform duration-300 lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <NavLink to="/" className="flex items-center gap-2.5">
            <Logo />
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              Petro<span className="text-cyan">Sense</span> AI
            </span>
          </NavLink>
          <button className="text-slate-400 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive ? 'bg-cyan/10 text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'}`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-cyan shadow-[0_0_8px_#22D3EE]" />}
                  <Icon size={17} className={isActive ? 'text-cyan' : 'text-slate-500 group-hover:text-slate-300'} />
                  <span className="flex-1">{label}</span>
                  {to === '/alerts' && activeAlerts > 0 && (
                    <span className="rounded-full bg-critical/20 px-1.5 font-mono text-[11px] text-[#FCA5A5]">{activeAlerts}</span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/[0.06] px-5 py-4 text-[11px] leading-relaxed text-slate-500">
          Press <kbd className="rounded border border-white/10 px-1 font-mono text-slate-400">Ctrl K</kbd> for commands
        </div>
      </aside>
    </>
  )
}
