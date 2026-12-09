import { useMemo, useState } from 'react'
import { Radar, Sparkles } from 'lucide-react'
import EChart from '../components/EChart'
import { Card, CardHeader, EmptyState, Item, PageHeader, Select, SourceBadge, Stagger, StatusBadge } from '../components/ui'
import { anomalyScore } from '../data/derive'
import { useAnomalies } from '../data/queries'
import { openCopilot } from '../features/copilot/copilotBus'
import { AXIS, GRID, LEGEND, TOOLTIP } from '../lib/chartTheme'
import { SEVERITY } from '../lib/severity'
import { useLive, useUi } from '../store/live'

const PALETTE = ['#22D3EE', '#3B82F6', '#A78BFA', '#F472B6', '#34D399', '#FBBF24', '#FB923C', '#94A3B8']
const TYPE_LABEL = {
  leak: 'Leak', overheating: 'Overheating', high_vibration: 'High vibration', pressure_anomaly: 'Pressure anomaly',
  flow_anomaly: 'Flow anomaly', energy_spike: 'Energy spike', stuck_sensor: 'Stuck sensor',
}

function seeded(i) {
  const x = Math.sin(i * 78.233) * 43758.5453
  return x - Math.floor(x)
}

function ScoreTimeline({ assets, history }) {
  const option = useMemo(() => {
    const series = assets.map((a, i) => ({
      type: 'line', name: a.id, showSymbol: false, smooth: 0.3,
      lineStyle: { width: 1.6, color: PALETTE[i % PALETTE.length] }, itemStyle: { color: PALETTE[i % PALETTE.length] },
      data: (history[a.id] ?? []).map((r) => [r.ts, anomalyScore(a, r).score]),
    }))
    series[0].markArea = {
      silent: true,
      data: [
        [{ yAxis: 0.55, itemStyle: { color: 'rgba(245,158,11,0.05)' } }, { yAxis: 0.7 }],
        [{ yAxis: 0.7, itemStyle: { color: 'rgba(249,115,22,0.07)' } }, { yAxis: 0.85 }],
        [{ yAxis: 0.85, itemStyle: { color: 'rgba(239,68,68,0.09)' } }, { yAxis: 1 }],
      ],
    }
    return {
      grid: { ...GRID, top: 36 },
      legend: { ...LEGEND, top: 0, type: 'scroll' },
      tooltip: { ...TOOLTIP, valueFormatter: (v) => v?.toFixed(2) },
      xAxis: { type: 'time', ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, formatter: '{HH}:{mm}' } },
      yAxis: { type: 'value', min: 0, max: 1, ...AXIS },
      series,
      animation: false,
    }
  }, [assets, history])
  return <EChart option={option} height={280} notMerge />
}

// asset x hour heatmap: past 23 h are sample values, the current hour is the live max score
function Heatmap({ assets, history, onPick }) {
  const option = useMemo(() => {
    const now = new Date()
    const hours = Array.from({ length: 24 }, (_, i) => {
      const d = new Date(now.getTime() - (23 - i) * 3600_000)
      return `${String(d.getHours()).padStart(2, '0')}:00`
    })
    const data = []
    assets.forEach((a, y) => {
      for (let x = 0; x < 23; x++) {
        const r = seeded(y * 31 + x + now.getDate() * 7)
        data.push([x, y, +(0.08 + r * r * 0.5).toFixed(2)])
      }
      const live = Math.max(0, ...(history[a.id] ?? []).slice(-30).map((r) => anomalyScore(a, r).score))
      data.push([23, y, +live.toFixed(2)])
    })
    return {
      grid: { left: 56, right: 16, top: 8, bottom: 56 },
      tooltip: { ...TOOLTIP, trigger: 'item', formatter: (p) => `${assets[p.value[1]].id} · ${hours[p.value[0]]}<br/>score <b>${p.value[2]}</b>` },
      xAxis: { type: 'category', data: hours, ...AXIS, axisLabel: { ...AXIS.axisLabel, interval: 2 }, splitArea: { show: false } },
      yAxis: { type: 'category', data: assets.map((a) => a.id), ...AXIS },
      visualMap: {
        min: 0, max: 1, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 160, itemWidth: 10, textStyle: { color: '#64748B', fontSize: 10 },
        inRange: { color: ['#0B1A2B', '#0E7490', '#22D3EE', '#F59E0B', '#F97316', '#EF4444'] }, calculable: false,
      },
      series: [{ type: 'heatmap', data, itemStyle: { borderColor: '#070B14', borderWidth: 2, borderRadius: 3 }, emphasis: { itemStyle: { borderColor: '#fff' } } }],
    }
  }, [assets, history])
  return <EChart option={option} height={330} onClick={(p) => onPick(assets[p.value[1]].id)} />
}

export default function AnomalyCenter() {
  const assets = useLive((s) => s.assets)
  const history = useLive((s) => s.history)
  const openAsset = useUi((s) => s.openAsset)
  const { data, source } = useAnomalies()
  const [severity, setSeverity] = useState('')
  const [asset, setAsset] = useState('')
  const [type, setType] = useState('')

  const rows = (data.anomalies ?? [])
    .filter((a) => !severity || a.severity === severity)
    .filter((a) => !asset || a.asset_id === asset)
    .filter((a) => !type || a.type === type)

  const explain = (a) =>
    openCopilot({
      question: `Explain the ${TYPE_LABEL[a.type] ?? a.type} anomaly on ${a.asset_id} (score ${a.score.toFixed(2)}, severity ${a.severity}). What is the likely cause and what should the operator do?`,
      assetId: a.asset_id,
    })

  return (
    <Stagger>
      <Item>
        <PageHeader title="Anomaly Center" subtitle="Anomaly score per asset (0 = normal, 1 = far outside normal). Scores above 0.55 are flagged.">
          <SourceBadge source={source} />
        </PageHeader>
      </Item>

      <div className="grid gap-4 xl:grid-cols-2">
        <Item>
          <Card>
            <CardHeader title="Anomaly score timeline" subtitle="Live, all assets · bands: medium / high / critical" icon={Radar} />
            <div className="px-2 pb-2"><ScoreTimeline assets={assets} history={history} /></div>
          </Card>
        </Item>
        <Item>
          <Card>
            <CardHeader title="Asset × hour heatmap" subtitle="Last 24 h · newest hour is live, earlier hours are sample values" right={<SourceBadge source="sample" />} />
            <div className="px-2 pb-2"><Heatmap assets={assets} history={history} onPick={openAsset} /></div>
          </Card>
        </Item>
      </div>

      <Item className="mt-4">
        <Card>
          <CardHeader
            title="Detected anomalies"
            subtitle={`${rows.length} shown`}
            right={
              <div className="flex flex-wrap gap-2">
                <Select value={severity} onChange={setSeverity} className="text-xs">
                  <option value="">All severities</option>
                  {Object.entries(SEVERITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </Select>
                <Select value={asset} onChange={setAsset} className="text-xs">
                  <option value="">All assets</option>
                  {assets.map((a) => <option key={a.id} value={a.id}>{a.id}</option>)}
                </Select>
                <Select value={type} onChange={setType} className="text-xs">
                  <option value="">All types</option>
                  {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </div>
            }
          />
          {!rows.length ? (
            <EmptyState icon={Radar} title="No anomalies right now">Try Demo Mode to inject a fault, or clear the filters.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="mt-3 w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-2 font-medium">Asset</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Severity</th>
                    <th className="px-3 py-2 font-medium">Score</th>
                    <th className="px-3 py-2 font-medium">Features</th>
                    <th className="px-5 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={`${a.asset_id}-${a.type}`} className="border-t border-white/[0.04] hover:bg-white/[0.02]">
                      <td className="px-5 py-3"><button onClick={() => openAsset(a.asset_id)} className="font-mono text-xs text-cyan hover:underline">{a.asset_id}</button></td>
                      <td className="px-3 py-3 text-slate-200">{TYPE_LABEL[a.type] ?? a.type}</td>
                      <td className="px-3 py-3"><StatusBadge status={a.severity} /></td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full" style={{ width: `${a.score * 100}%`, background: SEVERITY[a.severity]?.color }} />
                          </div>
                          <span className="font-mono text-xs text-slate-300">{a.score.toFixed(2)}</span>
                        </div>
                      </td>
                      <td className="max-w-[280px] truncate px-3 py-3 font-mono text-[11px] text-slate-500">
                        {Object.entries(a.features ?? {}).slice(0, 4).map(([k, v]) => `${k}=${v}`).join(' · ')}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button onClick={() => explain(a)} className="inline-flex items-center gap-1.5 rounded-lg border border-cyan/30 bg-cyan/10 px-2.5 py-1 text-xs text-cyan hover:bg-cyan/20">
                          <Sparkles size={12} /> Explain with AI
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </Item>
    </Stagger>
  )
}
