import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { isMuted, setMuted } from '../../lib/alarmSound'
import { SEVERITY, severityOf } from '../../lib/severity'
import AlertDrawer from './AlertDrawer'
import EmailStatus from './EmailStatus'
import { clock, dayLabel, timeAgo } from './timeFormat'
import { useAlerts } from './useAlerts'

import { ASSET_IDS as ASSETS } from '../../data/assets'
const STATUS_TABS = [
  { id: 'active', label: 'Active', match: (a) => a.status !== 'resolved' },
  { id: 'open', label: 'Open', match: (a) => a.status === 'open' },
  { id: 'ack', label: 'Acknowledged', match: (a) => a.status === 'ack' },
  { id: 'resolved', label: 'Resolved', match: (a) => a.status === 'resolved' },
  { id: 'all', label: 'All', match: () => true },
]

function StatusBadge({ status }) {
  const styles = {
    open: 'bg-[#FA5252]/15 text-[#E03131]',
    ack: 'bg-[#F59F00]/15 text-[#E67700]',
    resolved: 'bg-[#12B886]/15 text-[#0CA678]',
  }
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${styles[status] ?? 'bg-slate-100 text-slate-700'}`}>
      {status === 'ack' ? 'Acknowledged' : status[0].toUpperCase() + status.slice(1)}
    </span>
  )
}

const SEV_TINT = { critical: 'tint-rose', high: 'tint-peach', medium: 'tint-amber', low: 'tint-sky' }

function SummaryTile({ sevKey, count, active, onClick }) {
  const sev = SEVERITY[sevKey]
  return (
    <button
      onClick={onClick}
      className={`glass flex items-center gap-4 rounded-[20px] p-5 text-left hover:bg-slate-50 ${active ? 'ring-2 ring-indigo-400' : ''}`}
    >
      <span className={`bubble h-12 w-12 text-lg font-bold ${SEV_TINT[sevKey]}`}>{count}</span>
      <span>
        <span className="block text-sm font-semibold text-slate-900">{sev.label}</span>
        <span className="block text-xs text-slate-500">{count === 1 ? 'active alert' : 'active alerts'}</span>
      </span>
    </button>
  )
}

function SkeletonRows() {
  return (
    <div className="space-y-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-20 rounded-xl bg-slate-100" />
      ))}
    </div>
  )
}

export default function AlertsCenter() {
  // ?alert=<id> opens that alert (used by the global critical overlay and the command menu)
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('alert') ? Number(params.get('alert')) : null
  const setSelectedId = useCallback(
    (id) => setParams((p) => {
      const next = new URLSearchParams(p)
      if (id == null) next.delete('alert')
      else next.set('alert', String(id))
      return next
    }, { replace: true }),
    [setParams],
  )
  const [statusTab, setStatusTab] = useState('active')
  const [severities, setSeverities] = useState([]) // empty = all
  const [asset, setAsset] = useState('')
  const [search, setSearch] = useState('')
  const [muted, setMutedState] = useState(isMuted)

  const { alerts, loading, error, acknowledge, resolve } = useAlerts()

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
  const closeDrawer = useCallback(() => setSelectedId(null), [setSelectedId])

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Alerts Center</h1>
          <p className="mt-1 text-sm text-slate-600">Live alerts from the anomaly and pipeline checks. High and critical ones can also be emailed.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EmailStatus />
          <button
            onClick={() => {
              setMuted(!muted)
              setMutedState(!muted)
            }}
            className="btn btn-secondary"
            title="Alarm sound for new critical alerts"
          >
            {muted ? 'Sound off' : 'Sound on'}
          </button>
        </div>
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

      <div className="glass mt-6 flex flex-wrap items-center gap-3 rounded-[20px] p-3">
        <div className="flex rounded-full bg-slate-100 p-1">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setStatusTab(t.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${statusTab === t.id ? 'bg-indigo-500 text-white' : 'text-slate-500 hover:text-slate-900'}`}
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
                className="chip"
                style={on ? { borderColor: sev.color, color: sev.color, background: `${sev.color}14` } : undefined}
              >
                {sev.label}
              </button>
            )
          })}
        </div>
        <select
          value={asset}
          onChange={(e) => setAsset(e.target.value)}
          className="field"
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
          className="field min-w-40 flex-1 placeholder:text-slate-500"
        />
      </div>

      <div className="mt-6">
        {error && (
          <div className="mb-4 rounded-xl border border-[#FA5252]/30 bg-[#FA5252]/10 p-3 text-sm text-[#E03131]">
            Can't reach the backend ({error}). Retrying every 3 s…
          </div>
        )}
        {loading ? (
          <SkeletonRows />
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-16 text-center">
            <p className="text-3xl">✓</p>
            <p className="mt-2 font-medium text-slate-900">No alerts here</p>
            <p className="mt-1 text-sm text-slate-600">
              {alerts.length ? 'Nothing matches these filters.' : 'The plant is running normally.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <section key={group.label}>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{group.label}</h2>
                <ol className="relative space-y-3 border-l border-slate-200 pl-6">
                  {group.items.map((a) => {
                    const sev = severityOf(a.severity)
                    return (
                      <li key={a.id} className="relative">
                        <span
                          className="absolute -left-[31px] top-5 h-3 w-3 rounded-full ring-4 ring-page"
                          style={{ background: a.status === 'resolved' ? '#94A3B8' : sev.color }}
                        />
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(a.id)}
                          onKeyDown={(e) => e.key === 'Enter' && setSelectedId(a.id)}
                          className={`group flex cursor-pointer flex-wrap items-start gap-4 rounded-2xl border border-l-4 bg-white p-4 shadow-[0_6px_24px_-14px_rgba(30,34,57,0.15)] hover:bg-slate-50 ${selectedId === a.id ? 'border-indigo-400' : 'border-slate-200'} ${a.status === 'resolved' ? 'opacity-60' : ''}`}
                          style={{ borderLeftColor: sev.color }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-semibold uppercase" style={{ color: sev.color }}>
                                {sev.label}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">{a.asset_id}</span>
                              <StatusBadge status={a.status} />
                              {a.email_sent && <span className="text-slate-500">✉ emailed</span>}
                            </div>
                            <p className="mt-1.5 font-medium text-slate-900">{a.title}</p>
                            <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{a.message}</p>
                          </div>
                          <div className="flex flex-col items-end gap-2 text-right">
                            <span className="font-mono text-xs text-slate-600" title={clock(a.created_at)}>
                              {timeAgo(a.created_at)}
                            </span>
                            {a.status === 'open' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  acknowledge(a.id)
                                }}
                                className="rounded-md bg-slate-100 px-2.5 py-1 text-xs text-slate-900 hover:bg-slate-200"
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
    </div>
  )
}
