import { AnimatePresence, motion } from 'motion/react'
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
      <div className="flex items-start justify-between border-b border-white/[0.08] p-5">
        <div>
          <p className="font-mono text-xs text-cyan">{asset.id}</p>
          <h2 className="font-display text-lg font-semibold text-white">{asset.name}</h2>
          <p className="text-xs text-slate-500">{TYPE_LABEL[asset.asset_type]} · {asset.location}</p>
        </div>
        <button onClick={() => close(null)} className="text-slate-400 hover:text-white" aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        <div className="flex items-center gap-5">
          <Ring value={health} size={104} color={color}>
            <span className="font-mono text-2xl font-semibold text-white">{health ?? '—'}</span>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">health</span>
          </Ring>
          <div className="space-y-2">
            <StatusBadge status={status} />
            {prediction && (
              <div className="text-xs text-slate-400">
                <p>Failure risk (24 h): <span className="font-mono text-white">{Math.round(prediction.failure_prob * 100)}%</span></p>
                <p>Remaining life: <span className="font-mono text-white">{prediction.rul_capped ? '30 d+' : fmtHours(prediction.rul_hours)}</span></p>
              </div>
            )}
            {reading?.fault_label && <p className="text-xs text-[#FCA5A5]">Fault: {reading.fault_label.replace('_', ' ')}</p>}
          </div>
        </div>

        <div className="space-y-2">
          {METRIC_KEYS.filter((m) => reading?.[m] != null).map((m) => {
            const level = metricLevel(asset, m, reading[m])
            const c = statusColor(level)
            return (
              <div key={m} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                <div className="w-24">
                  <p className="text-[11px] text-slate-500">{METRICS[m].label}</p>
                  <p className="font-mono text-sm text-white">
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
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Recommended action</p>
            <p className="mt-1 text-sm text-slate-200">{prediction.recommendation.action}</p>
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t border-white/[0.08] p-4">
        <button
          onClick={() => {
            close(null)
            navigate(`/sensors?asset=${asset.id}`)
          }}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 py-2 text-sm text-slate-200 hover:bg-white/5"
        >
          <Activity size={15} /> Live sensors
        </button>
        <button
          onClick={() => openCopilot({ question: `What is the condition of ${asset.id} (${asset.name}) right now and what should I do?`, assetId: asset.id })}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan to-blue py-2 text-sm font-semibold text-[#070B14]"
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
    <AnimatePresence>
      {assetId && (
        <>
          <motion.div
            key="shade" className="fixed inset-0 z-40 bg-black/40"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => close(null)}
          />
          <motion.aside
            key="panel"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.3, ease: 'easeOut' }}
            className="fixed right-0 top-0 z-50 h-full w-full max-w-md border-l border-white/10 bg-[#0B1120]/95 backdrop-blur-xl"
          >
            <Body assetId={assetId} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
