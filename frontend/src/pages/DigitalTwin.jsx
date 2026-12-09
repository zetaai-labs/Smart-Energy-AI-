import { useMemo } from 'react'
import { Card, PageHeader, StatusBadge, StatusDot } from '../components/ui'
import { TYPE_LABEL } from '../data/assets'
import { assetStatus, healthScore } from '../data/derive'
import Twin2D from '../features/twin/Twin2D'
import { useLive, useUi } from '../store/live'

const LEGEND = [['ok', 'Normal'], ['medium', 'Warning'], ['high', 'High'], ['critical', 'Critical']]

export default function DigitalTwin() {
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const openAsset = useUi((s) => s.openAsset)
  const statuses = useMemo(() => Object.fromEntries(assets.map((a) => [a.id, assetStatus(a, latest[a.id])])), [assets, latest])

  return (
    <div>
      <PageHeader title="Digital Twin" subtitle="Plant layout with each asset in its live status colour. Click an asset for details." />
      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <Card className="flex flex-col p-4">
          <div className="min-h-[380px] flex-1">
            <Twin2D assets={assets} statuses={statuses} onSelect={openAsset} />
          </div>
          <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
            {LEGEND.map(([s, l]) => (
              <span key={s} className="flex items-center gap-1.5"><StatusDot status={s} size={8} /> {l}</span>
            ))}
          </div>
        </Card>
        <Card className="divide-y divide-slate-100">
          {assets.map((a) => (
            <button key={a.id} onClick={() => openAsset(a.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
              <StatusDot status={statuses[a.id]} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-slate-900"><span className="font-mono text-xs text-blue-600">{a.id}</span> {a.name}</p>
                <p className="text-xs text-slate-500">{TYPE_LABEL[a.asset_type]} · health {healthScore(a, latest[a.id]) ?? '—'}</p>
              </div>
              {statuses[a.id] !== 'ok' && <StatusBadge status={statuses[a.id]} />}
            </button>
          ))}
        </Card>
      </div>
    </div>
  )
}
