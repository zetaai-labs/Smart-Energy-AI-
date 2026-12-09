import { useCallback, useMemo, useState } from 'react'
import { playAlarm, isMuted, setMuted } from '../../lib/alarmSound'
import { SEVERITY, severityOf } from '../../lib/severity'
import AlertDrawer from './AlertDrawer'
import CriticalAlertOverlay from './CriticalAlertOverlay'
import { clock, dayLabel, timeAgo } from './timeFormat'
import { useAlerts } from './useAlerts'

const ASSETS = ['P-101', 'P-102', 'C-201', 'H-301', 'M-401', 'PL-1', 'PL-2', 'PL-3']
const STATUS_TABS = [
  { id: 'active', label: 'Active', match: (a) => a.status !== 'resolved' },
  { id: 'open', label: 'Open', match: (a) => a.status === 'open' },
  { id: 'ack', label: 'Acknowledged', match: (a) => a.status === 'ack' },
  { id: 'resolved', label: 'Resolved', match: (a) => a.status === 'resolved' },
  { id: 'all', label: 'All', match: () => true },
]

function StatusBadge({ status }) {
  const styles = {
    open: 'bg-[#EF4444]/15 text-[#FCA5A5]',
    ack: 'bg-[#F59E0B]/15 text-[#FCD34D]',
    resolved: 'bg-[#10B981]/15 text-[#6EE7B7]',
  }
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${styles[status] ?? 'bg-white/10 text-slate-300'}`}>
      {status === 'ack' ? 'Acknowledged' : status[0].toUpperCase() + status.slice(1)}
    </span>
  )
}

function SummaryTile({ sevKey, count, active, onClick }) {
  const sev = SEVERITY[sevKey]
  return (
    <button
      onClick={onClick}
      className={`rounded-2xl border bg-white/[0.04] p-4 text-left backdrop-blur-xl transition hover:bg-white/[0.07] ${active ? 'border-white/30' : 'border-white/[0.08]'}`}
      style={count > 0 && sevKey === 'critical' ? { boxShadow: `0 0 24px ${sev.color}40` } : undefined}
    >
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400">
        <span className="h-2 w-2 rounded-full" style={{ background: sev.color }} />
        {sev.label}
      </div>
      <div className="mt-2 font-mono text-3xl font-semibold" style={{ color: count > 0 ? sev.color : '#64748B' }}>
        {count}
      </div>
      <div className="text-[11px] text-slate-500">active</div>
    </button>
  )
}

function SkeletonRows() {
  return (
    <div className="space-y-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-xl bg-white/[0.04]" />
      ))}
    </div>
  )
}

export default function AlertsCenter() {
  const [critical, setCritical] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [statusTab, setStatusTab] = useState('active')
  const [severities, setSeverities] = useState([]) // empty = all
  const [asset, setAsset] = useState('')
  const [search, setSearch] = useState('')
  const [muted, setMutedState] = useState(isMuted)

  const onNewCritical = useCallback((alert) => {
    setCritical(alert)
    playAlarm()
  }, [])
  const { alerts, loading, error, acknowledge, resolve } = useAlerts({ onNewCritical })

  const activeCounts = useMemo(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 }
    for (const a of alerts) if (a.status !== 'resolved' && counts[a.severity] !== undefined) counts[a.severity]++
    return counts
  }, [alerts])

  const filtered = useMemo(() => {
    const tab = STATUS_TABS.find((t) => t.id === statusTab)
    const q = search.trim().toLowerCase()
    return alerts
      .filter(tab.match)
      .filter((a) => !severities.length || severities.includes(a.severity))
      .filter((a) => !asset || a.asset_id === asset)
      .filter((a) => !q || `${a.title} ${a.message} ${a.asset_id} ${a.alert_type}`.toLowerCase().includes(q))
  }, [alerts, statusTab, severities, asset, search])

  // Timeline groups: Today / Yesterday / date, newest first
  const groups = useMemo(() => {
    const out = []
    for (const a of filtered) {
      const label = dayLabel(a.created_at)
      if (!out.length || out[out.length - 1].label !== label) out.push({ label, items: [] })
      out[out.length - 1].items.push(a)
    }
    return out
  }, [filtered])

  const toggleSeverity = (s) => setSeverities((list) => (list.includes(s) ? list.filter((x) => x !== s) : [...list, s]))
  const selected = alerts.find((a) => a.id === selectedId) ?? null
  const closeDrawer = useCallback(() => setSelectedId(null), [])
  const dismissCritical = useCallback(() => setCritical(null), [])

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Alerts Center</h1>
          <p className="mt-1 text-sm text-slate-400">Live alerts from the anomaly, pipeline and maintenance engines. Updates every 3 seconds.</p>
        </div>
        <button
          onClick={() => {
            setMuted(!muted)
            setMutedState(!muted)
          }}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-300 hover:bg-white/5"
          title="Alarm sound for new critical alerts"
        >
          {muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {Object.keys(SEVERITY).map((s) => (
          <SummaryTile
            key={s}
            sevKey={s}
            count={activeCounts[s]}
            active={severities.length === 1 && severities[0] === s}
            onClick={() => setSeverities(severities.length === 1 && severities[0] === s ? [] : [s])}
          />
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3 backdrop-blur-xl">
        <div className="flex rounded-lg bg-black/20 p-0.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setStatusTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-sm transition ${statusTab === t.id ? 'bg-[#22D3EE]/15 text-[#22D3EE]' : 'text-slate-400 hover:text-white'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {Object.entries(SEVERITY).map(([key, sev]) => {
            const on = severities.includes(key)
            return (
              <button
                key={key}
                onClick={() => toggleSeverity(key)}
                className="rounded-full border px-2.5 py-1 text-xs transition"
                style={{ borderColor: on ? sev.color : 'rgba(255,255,255,0.1)', color: on ? sev.color : '#94A3B8', background: on ? `${sev.color}1A` : 'transparent' }}
              >
                {sev.label}
              </button>
            )
          })}
        </div>
        <select
          value={asset}
          onChange={(e) => setAsset(e.target.value)}
          className="rounded-lg border border-white/10 bg-[#0B1120] px-2 py-1.5 text-sm text-slate-200"
          aria-label="Filter by asset"
        >
          <option value="">All assets</option>
          {ASSETS.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search alerts…"
          className="min-w-40 flex-1 rounded-lg border border-white/10 bg-transparent px-3 py-1.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE]/60 focus:outline-none"
        />
      </div>

      <div className="mt-6">
        {error && (
          <div className="mb-4 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3 text-sm text-[#FCA5A5]">
            Can't reach the backend ({error}). Retrying every 3 s…
          </div>
        )}
        {loading ? (
          <SkeletonRows />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center">
            <p className="text-3xl">✓</p>
            <p className="mt-2 font-medium text-white">No alerts here</p>
            <p className="mt-1 text-sm text-slate-400">
              {alerts.length ? 'Nothing matches these filters.' : 'The plant is running normally.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <section key={group.label}>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{group.label}</h2>
                <ol className="relative space-y-3 border-l border-white/10 pl-6">
                  {group.items.map((a) => {
                    const sev = severityOf(a.severity)
                    return (
                      <li key={a.id} className="relative">
                        <span
                          className={`absolute -left-[31px] top-5 h-3 w-3 rounded-full ring-4 ring-[#070B14] ${a.status === 'open' && a.severity === 'critical' ? 'animate-pulse' : ''}`}
                          style={{ background: a.status === 'resolved' ? '#475569' : sev.color }}
                        />
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(a.id)}
                          onKeyDown={(e) => e.key === 'Enter' && setSelectedId(a.id)}
                          className={`group flex cursor-pointer flex-wrap items-start gap-4 rounded-xl border bg-white/[0.04] p-4 backdrop-blur-xl transition hover:bg-white/[0.07] ${selectedId === a.id ? 'border-[#22D3EE]/50' : 'border-white/[0.08]'} ${a.status === 'resolved' ? 'opacity-60' : ''}`}
                          style={{ boxShadow: `inset 3px 0 0 ${sev.color}` }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-semibold uppercase" style={{ color: sev.color }}>
                                {sev.label}
                              </span>
                              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-slate-200">{a.asset_id}</span>
                              <StatusBadge status={a.status} />
                              {a.email_sent && <span className="text-slate-500">✉ emailed</span>}
                            </div>
                            <p className="mt-1.5 font-medium text-white">{a.title}</p>
                            <p className="mt-0.5 line-clamp-2 text-sm text-slate-400">{a.message}</p>
                          </div>
                          <div className="flex flex-col items-end gap-2 text-right">
                            <span className="font-mono text-xs text-slate-400" title={clock(a.created_at)}>
                              {timeAgo(a.created_at)}
                            </span>
                            {a.status === 'open' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  acknowledge(a.id)
                                }}
                                className="rounded-md bg-white/10 px-2.5 py-1 text-xs text-white hover:bg-white/20"
                              >
                                Acknowledge
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>

      <AlertDrawer alert={selected} onClose={closeDrawer} onAck={acknowledge} onResolve={resolve} />
      <CriticalAlertOverlay
        alert={critical}
        onDismiss={dismissCritical}
        onView={(a) => {
          setCritical(null)
          setSelectedId(a.id)
        }}
      />
    </div>
  )
}
