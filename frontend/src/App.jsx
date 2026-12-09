import { useEffect, useState } from 'react'
import AlertsCenter from './features/alerts/AlertsCenter'
import CopilotPanel from './features/copilot/CopilotPanel'
import { API_URL, getJSON, USE_MOCKS } from './lib/api'

// Temporary shell until Shivanshu's router + app layout is merged. To mount there:
//   route "/alerts" -> <AlertsCenter />,  and render <CopilotPanel /> once in the layout.
function BackendStatus() {
  const [status, setStatus] = useState(USE_MOCKS ? 'mock' : 'checking')

  useEffect(() => {
    if (USE_MOCKS) return
    let cancelled = false
    const check = () =>
      getJSON('/health')
        .then(() => !cancelled && setStatus('online'))
        .catch(() => !cancelled && setStatus('offline'))
    check()
    const timer = setInterval(check, 15000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])

  const styles = {
    online: ['#10B981', 'Backend online'],
    offline: ['#EF4444', `Backend offline ${API_URL || '(127.0.0.1:8000)'}`],
    checking: ['#F59E0B', 'Connecting…'],
    mock: ['#38BDF8', 'Mock data'],
  }
  const [color, label] = styles[status]
  return (
    <span className="flex items-center gap-2 text-xs text-slate-400">
      <span className="h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
      {label}
    </span>
  )
}

export default function App() {
  return (
    <div className="min-h-screen bg-[#070B14] bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.08),transparent_60%)] text-white">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.06] bg-[#070B14]/80 px-6 py-3 backdrop-blur-xl">
        <span className="text-lg font-semibold tracking-tight">
          Petro<span className="text-[#22D3EE]">Sense</span> AI
        </span>
        <BackendStatus />
      </header>
      <AlertsCenter />
      <CopilotPanel />
    </div>
  )
}
