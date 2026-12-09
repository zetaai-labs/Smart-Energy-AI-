import { useEffect } from 'react'

// The "critical alert moment": red glow around the screen edge + an alert card that
// drops in from the top. Auto-hides after 8 s; the sound is played by the caller.
export default function CriticalAlertOverlay({ alert, onView, onDismiss }) {
  useEffect(() => {
    if (!alert) return
    const t = setTimeout(onDismiss, 8000)
    return () => clearTimeout(t)
  }, [alert, onDismiss])

  if (!alert) return null
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-[60] animate-[criticalGlow_1.2s_ease-in-out_infinite] shadow-[inset_0_0_120px_rgba(239,68,68,0.55)]" />
      <div className="fixed left-1/2 top-5 z-[61] w-[min(92vw,460px)] -translate-x-1/2 animate-[dropIn_400ms_ease-out]">
        <div role="alert" className="rounded-2xl border border-[#EF4444]/60 bg-[#1A0B10]/95 p-4 shadow-[0_0_40px_rgba(239,68,68,0.45)] backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="relative mt-1 flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#EF4444] opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-[#EF4444]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FCA5A5]">
                Critical · <span className="font-mono">{alert.asset_id}</span>
              </p>
              <p className="mt-0.5 font-semibold text-white">{alert.title}</p>
              <p className="mt-1 line-clamp-2 text-sm text-slate-300">{alert.message}</p>
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button onClick={onDismiss} className="rounded-lg px-3 py-1.5 text-sm text-slate-300 hover:bg-white/5">
              Dismiss
            </button>
            <button onClick={() => onView(alert)} className="rounded-lg bg-[#EF4444] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#F87171]">
              View alert
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
