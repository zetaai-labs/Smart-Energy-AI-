import { NavLink } from 'react-router-dom'
import { Sparkles, X } from 'lucide-react'
import { openCopilot } from '../features/copilot/copilotBus'
import { useAlertStore } from '../store/alerts'
import { useUi } from '../store/live'
import Logo from './Logo'
import { NAV } from './nav'

// Floating white sidebar: logo, navigation with a filled active pill, and a Copilot help card.
export default function Sidebar() {
  const open = useUi((s) => s.sidebarOpen)
  const setOpen = useUi((s) => s.setSidebarOpen)
  const activeAlerts = useAlertStore((s) => s.alerts.filter((a) => a.status === 'open').length)

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 w-[17rem] p-3 lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="glass flex h-full flex-col rounded-[24px]">
          <div className="flex h-16 items-center justify-between px-5">
            <NavLink to="/" className="flex items-center gap-2.5">
              <Logo size={32} />
              <span className="text-[17px] font-bold tracking-tight text-slate-900">PetroSense AI</span>
            </NavLink>
            <button className="text-slate-400 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>

          <p className="px-6 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Menu</p>
          <nav className="flex-1 space-y-1 overflow-y-auto px-3">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${isActive ? 'bg-indigo-500 text-white shadow-[0_8px_18px_-10px_rgba(99,102,241,0.9)]' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon size={18} />
                    <span className="flex-1 truncate">{label}</span>
                    {to === '/alerts' && activeAlerts > 0 && (
                      <span className={`rounded-full px-2 text-[11px] font-semibold ${isActive ? 'bg-white/25 text-white' : 'bg-rose-50 text-rose-600'}`}>{activeAlerts}</span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="m-3 rounded-[18px] bg-indigo-50 p-4">
            <span className="bubble h-9 w-9 bg-indigo-500 text-white"><Sparkles size={16} /></span>
            <p className="mt-3 text-sm font-semibold text-slate-900">Need help?</p>
            <p className="mt-0.5 text-xs text-slate-500">Ask the AI Copilot about any asset, alert or SOP.</p>
            <button onClick={() => openCopilot({})} className="btn btn-primary btn-sm mt-3 w-full">Ask Copilot</button>
            <p className="mt-3 text-center text-[11px] text-slate-400">
              <kbd className="rounded bg-white px-1 text-slate-500 ring-1 ring-slate-200">Ctrl K</kbd> for commands
            </p>
          </div>
        </div>
      </aside>
    </>
  )
}
