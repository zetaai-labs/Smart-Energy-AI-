import { lazy, Suspense, useMemo, useState } from 'react'
import { Box, Map as MapIcon } from 'lucide-react'
import { Card, Item, PageHeader, Segmented, Skeleton, Stagger, StatusBadge, StatusDot } from '../components/ui'
import { TYPE_LABEL } from '../data/assets'
import { assetStatus, healthScore } from '../data/derive'
import Twin2D from '../features/twin/Twin2D'
import { useLive, useUi } from '../store/live'

const Twin3D = lazy(() => import('../features/twin/Twin3D'))

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

export default function DigitalTwin() {
  const [webgl] = useState(hasWebGL)
  const [view, setView] = useState(webgl ? '3d' : '2d')
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const openAsset = useUi((s) => s.openAsset)
  const statuses = useMemo(() => Object.fromEntries(assets.map((a) => [a.id, assetStatus(a, latest[a.id])])), [assets, latest])

  return (
    <Stagger>
      <Item>
        <PageHeader title="3D Digital Twin" subtitle="Every asset glows in its live status colour. Drag to orbit, scroll to zoom, click an asset for details.">
          <Segmented
            value={view}
            onChange={setView}
            options={[{ id: '3d', label: webgl ? '3D view' : '3D (no WebGL)' }, { id: '2d', label: '2D map' }]}
          />
        </PageHeader>
      </Item>
      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <Item>
          <Card className="relative h-[62vh] min-h-[420px] overflow-hidden">
            {view === '3d' && webgl ? (
              <Suspense fallback={<Skeleton className="h-full w-full rounded-none" />}>
                <Twin3D assets={assets} statuses={statuses} onSelect={openAsset} />
              </Suspense>
            ) : (
              <div className="h-full p-4"><Twin2D assets={assets} statuses={statuses} onSelect={openAsset} /></div>
            )}
            <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-3 rounded-lg bg-black/50 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
              {[['ok', 'Normal'], ['medium', 'Warning'], ['high', 'High'], ['critical', 'Critical']].map(([s, l]) => (
                <span key={s} className="flex items-center gap-1.5"><StatusDot status={s} size={7} /> {l}</span>
              ))}
            </div>
            <div className="pointer-events-none absolute right-3 top-3 rounded-lg bg-black/50 px-2 py-1 text-[11px] text-slate-400 backdrop-blur">
              {view === '3d' ? <Box size={12} className="mr-1 inline" /> : <MapIcon size={12} className="mr-1 inline" />}
              {view === '3d' ? 'react-three-fiber' : 'SVG fallback'}
            </div>
          </Card>
        </Item>
        <Item>
          <Card className="divide-y divide-white/[0.05]">
            {assets.map((a) => (
              <button key={a.id} onClick={() => openAsset(a.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.04]">
                <StatusDot status={statuses[a.id]} pulse={statuses[a.id] !== 'ok'} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-white"><span className="font-mono text-xs text-cyan">{a.id}</span> {a.name}</p>
                  <p className="text-[11px] text-slate-500">{TYPE_LABEL[a.asset_type]} · health {healthScore(a, latest[a.id]) ?? '—'}</p>
                </div>
                {statuses[a.id] !== 'ok' && <StatusBadge status={statuses[a.id]} />}
              </button>
            ))}
          </Card>
        </Item>
      </div>
    </Stagger>
  )
}
