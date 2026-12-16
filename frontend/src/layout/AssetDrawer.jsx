import { useNavigate } from 'react-router-dom'
import { Activity, Bot, X } from 'lucide-react'
import { Ring, Sparkline, StatusBadge } from '../components/ui'
import { METRICS, METRIC_KEYS, metricLevel, TYPE_LABEL } from '../data/assets'
import { assetStatus, healthScore } from '../data/derive'
import { useMaintenance } from '../data/queries'
import { openCopilot } from '../features/copilot/copilotBus'
import { fmtHours, fmtNum } from '../lib/format'
import { statusColor } from '../lib/severity'
import { useLive, useUi } from '../store/live'

const EMPTY = []

function Body({ assetId }) {
  const asset = useLive((s) => s.assets.find((a) => a.id === assetId))
  const reading = useLive((s) => s.latest[assetId])
  const history = useLive((s) => s.history[assetId] ?? EMPTY)
  const prediction = useMaintenance().data.predictions?.find((p) => p.asset_id === assetId)
  const close = useUi((s) => s.openAsset)
  const navigate = useNavigate()
  if (!asset) return null
  const status = assetStatus(asset, reading)
  const health = healthScore(asset, reading)
  const color = statusColor(status)
  const tail = history.slice(-60)

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between border-b border-slate-200 p-5">
        <div>
          <p className="font-mono text-xs text-indigo-600">{asset.id}</p>
          <h2 className="text-lg font-semibold text-slate-900">{asset.name}</h2>
          <p className="text-xs text-slate-500">{TYPE_LABEL[asset.asset_type]} · {asset.location}</p>
        </div>
        <button onClick={() => close(null)} className="text-slate-600 hover:text-slate-900" aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        <div className="flex items-center gap-5">
          <Ring value={health} size={104} color={color}>
            <span className="font-mono text-2xl font-semibold text-slate-900">{health ?? '—'}</span>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">health</span>
          </Ring>
          <div className="space-y-2">
            <StatusBadge status={status} />
            {prediction && (
              <div className="text-xs text-slate-600">
                <p>Failure risk (24 h): <span className="font-mono text-slate-900">{Math.round(prediction.failure_prob * 100)}%</span></p>
                <p>Remaining life: <span className="font-mono text-slate-900">{prediction.rul_capped ? '30 d+' : fmtHours(prediction.rul_hours)}</span></p>
              </div>
            )}
            {reading?.fault_label && <p className="text-xs text-[#E03131]">Fault: {reading.fault_label.replace('_', ' ')}</p>}
          </div>
        </div>

        <div className="space-y-2">
          {METRIC_KEYS.filter((m) => reading?.[m] != null).map((m) => {
            const level = metricLevel(asset, m, reading[m])
            const c = statusColor(level)
            return (
              <div key={m} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-3 py-2">
                <div className="w-24">
                  <p className="text-[11px] text-slate-500">{METRICS[m].label}</p>
                  <p className="font-mono text-sm text-slate-900">
                    {fmtNum(reading[m], METRICS[m].digits)} <span className="text-[10px] text-slate-500">{METRICS[m].unit}</span>
                  </p>
                </div>
                <div className="flex-1"><Sparkline values={tail.map((r) => r[m])} color={c} width={180} height={30} /></div>
                <span className="h-2 w-2 rounded-full" style={{ background: c }} />
              </div>
            )
          })}
          {!reading && <p className="text-sm text-slate-500">Waiting for readings…</p>}
        </div>

        {prediction?.recommendation?.action && (
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Recommended action</p>
            <p className="mt-1 text-sm text-slate-800">{prediction.recommendation.action}</p>
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t border-slate-200 p-4">
        <button
          onClick={() => {
            close(null)
            navigate(`/sensors?asset=${asset.id}`)
          }}
          className="btn btn-secondary flex-1 py-2.5"
        >
          <Activity size={15} /> Live sensors
        </button>
        <button
          onClick={() => openCopilot({ question: `What is the condition of ${asset.id} (${asset.name}) right now and what should I do?`, assetId: asset.id })}
          className="btn btn-primary flex-1 py-2.5"
        >
          <Bot size={15} /> Ask Copilot
        </button>
      </div>
    </div>
  )
}

// Slide-over with the live state of one asset (opened from the twin, grids, command menu)
export default function AssetDrawer() {
  const assetId = useUi((s) => s.assetDrawer)
  const close = useUi((s) => s.openAsset)
  return (
    assetId && (
      <>
        <div className="fixed inset-0 z-40 bg-slate-900/30" onClick={() => close(null)} />
        <aside className="fixed right-0 top-0 z-50 h-full w-full max-w-md border-l border-slate-200 bg-white shadow-xl">
          <Body assetId={assetId} />
        </aside>
      </>
    )
  )
}
