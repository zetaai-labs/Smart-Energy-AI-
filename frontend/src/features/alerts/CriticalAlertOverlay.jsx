import { useEffect } from 'react'

// The "critical alert moment": an alert card at the top of the screen. Auto-hides after 8 s; the sound is played by the caller.
export default function CriticalAlertOverlay({ alert, onView, onDismiss }) {
  useEffect(() => {
    if (!alert) return
    const t = setTimeout(onDismiss, 8000)
    return () => clearTimeout(t)
  }, [alert, onDismiss])

  if (!alert) return null
  return (
    <div className="fixed left-1/2 top-4 z-[61] w-[min(92vw,460px)] -translate-x-1/2">
      <div role="alert" className="rounded-xl border border-red-300 border-l-4 border-l-red-600 bg-white p-4 shadow-lg">
        <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
          Critical alert · <span className="font-mono">{alert.asset_id}</span>
        </p>
        <p className="mt-1 font-semibold text-slate-900">{alert.title}</p>
        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{alert.message}</p>
        <div className="mt-3 flex justify-end gap-2">
          <button onClick={onDismiss} className="btn btn-secondary">Dismiss</button>
          <button onClick={() => onView(alert)} className="btn btn-danger">View alert</button>
        </div>
      </div>
    </div>
  )
}
