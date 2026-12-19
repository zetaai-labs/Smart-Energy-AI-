import { useMemo, useState } from 'react'
import { Gauge, Radar, ShieldAlert, Siren, Sparkles } from 'lucide-react'
import EChart from '../components/EChart'
import { Card, CardHeader, EmptyState, Item, PageHeader, Select, SourceBadge, Stagger, StatCard, StatusBadge } from '../components/ui'
import { anomalyScore, severityFromScore } from '../data/derive'
import { useAnomalies, useAnomalyHeatmap } from '../data/queries'
import { openCopilot } from '../features/copilot/copilotBus'
import { AXIS, GRID, LEGEND, TOOLTIP } from '../lib/chartTheme'
import { SEVERITY } from '../lib/severity'
import { useLive, useUi } from '../store/live'

const PALETTE = ['#6366F1', '#FF922B', '#7048E8', '#E64980', '#12B886', '#F59F00', '#FD7E14', '#64748B']
const TYPE_LABEL = {
  leak: 'Pipeline leak',
  blockage: 'Pipeline blockage',
  overheating: 'Overheating',
  high_vibration: 'High vibration',
  pressure_anomaly: 'Pressure anomaly',
  flow_anomaly: 'Flow anomaly',
  energy_spike: 'Energy spike',
  stuck_sensor: 'Stuck sensor',
  unusual_pattern: 'Unusual pattern',
  missing_data: 'Missing data',
  sudden_spike: 'Sudden spike',
  out_of_range: 'Out of range',
}

// Same bands as the severity chips: normal stays pale, only flagged hours are coloured
const HEAT_SCALE = {
  type: 'piecewise', orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 14, itemHeight: 10,
  textStyle: { color: '#64748B', fontSize: 10 },
  pieces: [
    { lt: 0.45, label: 'normal', color: '#EEF2F6' },
    { gte: 0.45, lt: 0.6, label: 'elevated', color: '#BAE6FD' },
    { gte: 0.6, lt: 0.7, label: 'low', color: '#339AF0' },
    { gte: 0.7, lt: 0.8, label: 'medium', color: '#F59F00' },
    { gte: 0.8, lt: 0.9, label: 'high', color: '#FD7E14' },
    { gte: 0.9, label: 'critical', color: '#FA5252' },
  ],
}

function seeded(i) {
  const x = Math.sin(i * 78.233) * 43758.5453
  return x - Math.floor(x)
}

function ScoreTimeline({ assets, history }) {
  const option = useMemo(() => {
    const flagged = []
    const series = assets.map((a, i) => {
      const data = (history[a.id] ?? []).map((r) => {
        const score = anomalyScore(a, r).score
        const sev = severityFromScore(score)
        if (sev) flagged.push({ value: [r.ts, score], asset: a.id, itemStyle: { color: SEVERITY[sev].color } })
        return [r.ts, score]
      })
      return {
        type: 'line', name: a.id, showSymbol: false, smooth: 0.3, data,
        lineStyle: { width: 1.2, color: PALETTE[i % PALETTE.length], opacity: 0.75 }, itemStyle: { color: PALETTE[i % PALETTE.length] },
      }
    })
    // dots coloured by severity on every flagged reading
    series.push({
      type: 'scatter', name: 'flagged', symbolSize: 7, data: flagged, z: 5,
      tooltip: { trigger: 'item', formatter: (p) => `${p.data.asset}<br/>score <b>${p.data.value[1].toFixed(2)}</b>` },
    })
    series[0].markArea = {
      silent: true,
      data: [
        [{ yAxis: 0.6, itemStyle: { color: 'rgba(51,154,240,0.04)' } }, { yAxis: 0.7 }],
        [{ yAxis: 0.7, itemStyle: { color: 'rgba(245,159,0,0.05)' } }, { yAxis: 0.8 }],
        [{ yAxis: 0.8, itemStyle: { color: 'rgba(253,126,20,0.07)' } }, { yAxis: 0.9 }],
        [{ yAxis: 0.9, itemStyle: { color: 'rgba(250,82,82,0.09)' } }, { yAxis: 1 }],
      ],
    }
    return {
      grid: { ...GRID, top: 36 },
      legend: { ...LEGEND, top: 0, type: 'scroll', data: assets.map((a) => a.id) },
      tooltip: { ...TOOLTIP, valueFormatter: (v) => v?.toFixed(2) },
      xAxis: { type: 'time', ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, formatter: '{HH}:{mm}' } },
      yAxis: { type: 'value', min: 0, max: 1, ...AXIS },
      series,
      animation: false,
    }
  }, [assets, history])
  return <EChart option={option} height={280} notMerge />
}

// asset x hour heatmap. From GET /api/anomalies/heatmap when the backend has it;
// otherwise past 23 h are sample values and the current hour is the live max score.
function Heatmap({ assets, history, onPick, api }) {
  const option = useMemo(() => {
    if (api) {
      const labels = api.hours.map((h) => new Date(h).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
      return {
        grid: { left: 56, right: 16, top: 8, bottom: 56 },
        tooltip: { ...TOOLTIP, trigger: 'item', formatter: (p) => `${api.assets[p.value[1]]} · ${labels[p.value[0]]}<br/>max score <b>${p.value[2]}</b>` },
        xAxis: { type: 'category', data: labels, ...AXIS, axisLabel: { ...AXIS.axisLabel, interval: 2 } },
        yAxis: { type: 'category', data: api.assets, ...AXIS },
        visualMap: HEAT_SCALE,
        series: [{ type: 'heatmap', data: api.cells, itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 3 } }],
      }
    }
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
      visualMap: HEAT_SCALE,
      series: [{ type: 'heatmap', data, itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 3 }, emphasis: { itemStyle: { borderColor: '#0F172A' } } }],
    }
  }, [assets, history, api])
  const ids = api?.assets ?? assets.map((a) => a.id)
  return <EChart option={option} height={330} notMerge onClick={(p) => onPick(ids[p.value[1]])} />
}

export default function AnomalyCenter() {
  const assets = useLive((s) => s.assets)
  const history = useLive((s) => s.history)
  const openAsset = useUi((s) => s.openAsset)
  const { data, source, simulatedOverlay } = useAnomalies()
  const heat = useAnomalyHeatmap(24)
  const [severity, setSeverity] = useState('')
  const [asset, setAsset] = useState('')
  const [type, setType] = useState('')

  const rows = (data.anomalies ?? [])
    .filter((a) => !severity || a.severity === severity)
    .filter((a) => !asset || a.asset_id === asset)
    .filter((a) => !type || a.type === type)

  const all = data.anomalies ?? []
  const live = all.filter((a) => a.source !== 'stored')
  const flaggedAssets = new Set(live.map((a) => a.asset_id)).size
  const critical = live.filter((a) => a.severity === 'critical').length
  const topScore = live.reduce((m, a) => Math.max(m, a.score ?? 0), 0)

  const explain = (a) =>
    openCopilot({
      question: `Explain the ${TYPE_LABEL[a.type] ?? a.type} anomaly on ${a.asset_id} (score ${a.score.toFixed(2)}, severity ${a.severity}). What is the likely cause and what should the operator do?`,
      assetId: a.asset_id,
    })

  return (
    <Stagger>
      <Item>
        <PageHeader title="Anomaly Center" subtitle="Anomaly score per asset (0 = normal, 1 = far outside normal). Flagged from 0.60: low 0.6, medium 0.7, high 0.8, critical 0.9 or any hard limit crossed.">
          {simulatedOverlay && <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-rose-600">+ simulated fault</span>}
          <SourceBadge source={source} />
        </PageHeader>
      </Item>

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Radar} tint="indigo" label="Anomalies now" value={live.length} sub={`${all.length - live.length} from history`} />
        <StatCard icon={Siren} tint="rose" label="Critical" value={critical} sub="score 0.9+ or hard limit" trend={critical ? 'Act now' : 'None'} trendGood={!critical} />
        <StatCard icon={ShieldAlert} tint="amber" label="Assets flagged" value={flaggedAssets} unit={`/ ${assets.length}`} sub="with a live anomaly" />
        <StatCard icon={Gauge} tint="violet" label="Highest score" value={live.length ? topScore.toFixed(2) : '—'} sub="0 = normal, 1 = far outside" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Item>
          <Card>
            <CardHeader title="Anomaly score timeline" subtitle="Live, all assets · bands: medium / high / critical" icon={Radar} />
            <div className="px-2 pb-2"><ScoreTimeline assets={assets} history={history} /></div>
          </Card>
        </Item>
        <Item>
          <Card>
            <CardHeader
              title="Asset × hour heatmap"
              subtitle={heat.data ? `Max score per hour · last 24 h of data (until ${new Date(heat.data.data_until).toLocaleString()})` : 'Last 24 h · newest hour is live, earlier hours are sample values'}
              right={<SourceBadge source={heat.source} />}
            />
            <div className="px-2 pb-2"><Heatmap assets={assets} history={history} onPick={openAsset} api={heat.data} /></div>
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
                  {rows.map((a, i) => (
                    <tr key={`${a.asset_id}-${a.type}-${a.detected_at ?? i}-${i}`} className="border-t border-slate-200 hover:bg-slate-50">
                      <td className="px-5 py-3"><button onClick={() => openAsset(a.asset_id)} className="font-mono text-xs text-indigo-600 hover:underline">{a.asset_id}</button></td>
                      <td className="px-3 py-3 text-slate-800">
                        {TYPE_LABEL[a.type] ?? a.type}
                        {a.source === 'stored' && <span className="ml-1.5 text-[10px] text-slate-500">history</span>}
                      </td>
                      <td className="px-3 py-3"><StatusBadge status={a.severity} /></td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full" style={{ width: `${a.score * 100}%`, background: SEVERITY[a.severity]?.color }} />
                          </div>
                          <span className="font-mono text-xs text-slate-700">{a.score.toFixed(2)}</span>
                        </div>
                      </td>
                      <td className="max-w-[280px] truncate px-3 py-3 font-mono text-[11px] text-slate-500">
                        {Object.entries(a.features ?? {}).slice(0, 4).map(([k, v]) => `${k}=${v}`).join(' · ')}
                        {a.recommended_action && (
                          <p className="mt-1 whitespace-normal font-sans text-xs text-slate-700">
                            {a.recommended_action} <span className="text-slate-500">({a.sop})</span>
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button onClick={() => explain(a)} className="btn btn-accent btn-sm">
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
