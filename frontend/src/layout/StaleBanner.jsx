import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { parseTime } from '../lib/api'
import { useLive } from '../store/live'

const STALE_MS = 2 * 60_000

// Backend mode, but the newest reading is minutes old: the server has no live sensor
// loop running, so charts would stay flat. Say so, and offer the simulator.
export default function StaleBanner() {
  const source = useLive((s) => s.source)
  const newest = useLive((s) => {
    let max = 0
    for (const r of Object.values(s.latest)) {
      const t = r.measured_at ? parseTime(r.measured_at)?.getTime() ?? 0 : 0
      if (t > max) max = t
    }
    return max
  })
  const setPreference = useLive((s) => s.setPreference)
  const [now, setNow] = useState(() => Date.now())
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])

  if (source !== 'backend' || !newest || hidden || now - newest < STALE_MS) return null
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-[#F59E0B]/20 bg-[#F59E0B]/[0.07] px-4 py-2 text-xs text-[#FCD34D] md:px-6">
      <Clock size={14} />
      <span className="flex-1">
        Backend readings stopped at {new Date(newest).toLocaleString()}: no live sensor loop is running on the server, so live charts stay flat.
        Pages still use the real database for alerts, anomalies, pipeline, maintenance, forecast and analytics.
      </span>
      <button onClick={() => setPreference('simulator')} className="btn btn-sm bg-[#F59E0B] text-[#1a1000] hover:bg-[#FBBF24]">
        Use simulator
      </button>
      <button onClick={() => setHidden(true)} className="btn btn-secondary btn-sm">Dismiss</button>
    </div>
  )
}
