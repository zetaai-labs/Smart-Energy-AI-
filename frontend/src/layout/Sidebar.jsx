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
      {open && <div className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <NavLink to="/" className="flex items-center gap-2.5">
            <Logo />
            <span className="text-base font-semibold text-slate-900">
              PetroSense AI
            </span>
          </NavLink>
          <button className="text-slate-600 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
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
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-blue-50 font-medium text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={17} className={isActive ? 'text-blue-600' : 'text-slate-500'} />
                  <span className="flex-1">{label}</span>
                  {to === '/alerts' && activeAlerts > 0 && (
                    <span className="rounded-full bg-red-100 px-1.5 text-[11px] font-medium text-red-700">{activeAlerts}</span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 px-5 py-4 text-[11px] leading-relaxed text-slate-500">
          Press <kbd className="rounded border border-slate-300 bg-slate-50 px-1 font-mono text-slate-600">Ctrl K</kbd> for commands
        </div>
      </aside>
    </>
  )
}
