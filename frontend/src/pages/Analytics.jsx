import { useMemo, useState } from 'react'
import { ChartColumn, Download, FileText, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import EChart from '../components/EChart'
import { Card, CardHeader, Item, PageHeader, Select, SourceBadge, Stagger } from '../components/ui'
import { METRICS, METRIC_KEYS } from '../data/assets'
import { correlation, healthScore, TARIFF_INR_PER_KWH } from '../data/derive'
import { useEnergyInsights, useHistoryCompare, useKpis, useTrends } from '../data/queries'
import { AXIS, GRID, LEGEND, TOOLTIP } from '../lib/chartTheme'
import { exportReport } from '../lib/exportReport'
import { fmtInr, fmtNum } from '../lib/format'
import { useAlertStore } from '../store/alerts'
import { useLive } from '../store/live'

const EMPTY = []

function TrendsChart({ points }) {
  const option = useMemo(() => ({
    grid: { ...GRID, top: 36, right: 48 },
    legend: { ...LEGEND, top: 0 },
    tooltip: TOOLTIP,
    xAxis: { type: 'category', data: points.map((p) => p.date.slice(5)), ...AXIS },
    yAxis: [
      { type: 'value', name: 'MWh', ...AXIS, nameTextStyle: { color: '#64748B', fontSize: 10 } },
      { type: 'value', name: 'alerts', ...AXIS, splitLine: { show: false }, nameTextStyle: { color: '#64748B', fontSize: 10 } },
    ],
    series: [
      { type: 'bar', name: 'Energy (MWh)', data: points.map((p) => +(p.energy_kwh / 1000).toFixed(1)), barWidth: '45%', itemStyle: { borderRadius: [4, 4, 0, 0], color: '#3B82F6' } },
      { type: 'line', name: 'Throughput (k m³)', data: points.map((p) => +(p.throughput_m3 / 1000).toFixed(1)), smooth: 0.3, symbolSize: 5, lineStyle: { color: '#22D3EE', width: 2 }, itemStyle: { color: '#22D3EE' } },
      { type: 'line', name: 'Alerts', yAxisIndex: 1, data: points.map((p) => p.alerts), step: 'middle', symbol: 'none', lineStyle: { color: '#F97316', width: 1.5 }, itemStyle: { color: '#F97316' } },
    ],
  }), [points])
  return <EChart option={option} height={300} />
}

function CorrelationHeatmap({ history, metrics }) {
  const option = useMemo(() => {
    const m = correlation(history, metrics)
    const data = []
    m.forEach((row, i) => row.forEach((v, j) => data.push([j, i, v])))
    const labels = metrics.map((k) => METRICS[k].short)
    return {
      grid: { left: 60, right: 16, top: 8, bottom: 56 },
      tooltip: { ...TOOLTIP, trigger: 'item', formatter: (p) => `${labels[p.value[1]]} × ${labels[p.value[0]]}: <b>${p.value[2]}</b>` },
      xAxis: { type: 'category', data: labels, ...AXIS },
      yAxis: { type: 'category', data: labels, ...AXIS },
      visualMap: { min: -1, max: 1, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 140, itemWidth: 10, textStyle: { color: '#64748B', fontSize: 10 }, inRange: { color: ['#3B82F6', '#0B1120', '#F97316'] } },
      series: [{ type: 'heatmap', data, label: { show: true, color: '#E2E8F0', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' }, itemStyle: { borderColor: '#070B14', borderWidth: 2, borderRadius: 4 } }],
    }
  }, [history, metrics])
  return <EChart option={option} height={300} />
}

function sum(list, key) {
  return list.reduce((s, p) => s + (p[key] ?? 0), 0)
}

function change(a, b) {
  return b ? ((a - b) / b) * 100 : 0
}

export default function Analytics() {
  const { data: trends, source } = useTrends(14)
  const { data: kpis } = useKpis()
  const { data: insights } = useEnergyInsights()
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const alerts = useAlertStore((s) => s.alerts)
  const [assetId, setAssetId] = useState(assets[0]?.id)
  const history = useLive((s) => s.history[assetId] ?? EMPTY)
  const asset = assets.find((a) => a.id === assetId)
  const metrics = METRIC_KEYS.filter((m) => asset?.baseline?.[m] != null)
  const points = trends.points ?? []
  // period A = recent days, period B = the same number of days before (max 7 each)
  const span = Math.max(1, Math.min(7, Math.floor(points.length / 2)))
  const thisWeek = points.slice(-span)
  const lastWeek = points.slice(-2 * span, -span)

  const [draft, setDraft] = useState({ a_start: '', a_end: '', b_start: '', b_end: '' })
  const [periods, setPeriods] = useState(null)
  const { data: cmp } = useHistoryCompare(periods)
  const A = cmp?.period_a ?? { energy_kwh: sum(thisWeek, 'energy_kwh'), throughput_m3: sum(thisWeek, 'throughput_m3'), alerts: sum(thisWeek, 'alerts'), downtime_h: sum(thisWeek, 'downtime_h'), days: thisWeek.length }
  const B = cmp?.period_b ?? { energy_kwh: sum(lastWeek, 'energy_kwh'), throughput_m3: sum(lastWeek, 'throughput_m3'), alerts: sum(lastWeek, 'alerts'), downtime_h: sum(lastWeek, 'downtime_h'), days: lastWeek.length }
  const periodLabel = (p) => (p.start ? `${new Date(p.start).toLocaleDateString([], { day: 'numeric', month: 'short' })} – ${new Date(p.end).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : `${p.days} days`)

  const compare = [
    ['Energy', A.energy_kwh, B.energy_kwh, 'kWh', true],
    ['Throughput', A.throughput_m3, B.throughput_m3, 'm³', false],
    ['Alerts', A.alerts, B.alerts, '', true],
    ['Downtime', A.downtime_h, B.downtime_h, 'h', true],
  ]
  const intensityNow = A.energy_kwh / (A.throughput_m3 || 1)
  const intensityPrev = B.energy_kwh / (B.throughput_m3 || 1)

  const autoInsights = (() => {
    const out = []
    const e = change(A.energy_kwh, B.energy_kwh)
    out.push(`Energy use is ${e >= 0 ? 'up' : 'down'} ${Math.abs(e).toFixed(1)}% vs the previous period (${fmtNum(A.energy_kwh / 1000, 1)} MWh in ${periodLabel(A)}).`)
    if (cmp?.savings?.inr) out.push(`${cmp.savings.inr > 0 ? 'Better' : 'Worse'} energy intensity is worth ${fmtInr(Math.abs(cmp.savings.inr))} over the recent period.`)
    const ic = change(intensityNow, intensityPrev)
    out.push(`Energy intensity ${ic <= 0 ? 'improved' : 'worsened'} by ${Math.abs(ic).toFixed(1)}%: ${intensityNow.toFixed(3)} kWh per m³ moved.`)
    if (insights.top_consumers?.[0]) out.push(`${insights.top_consumers[0].asset_id} is the biggest consumer right now at ${fmtNum(insights.top_consumers[0].power_kw)} kW.`)
    if (insights.potential_savings_inr_per_day > 0) out.push(`Fixing the current energy waste would save about ${fmtInr(insights.potential_savings_inr_per_day)} per day.`)
    const worst = assets.map((a) => [a, healthScore(a, latest[a.id])]).filter(([, h]) => h != null).sort((x, y) => x[1] - y[1])[0]
    if (worst) out.push(`Lowest health score: ${worst[0].id} (${worst[0].name}) at ${worst[1]}/100.`)
    const open = alerts.filter((a) => a.status === 'open').length
    out.push(open ? `${open} alert${open > 1 ? 's are' : ' is'} still open and need an owner.` : 'No open alerts. All alerts are acknowledged or resolved.')
    return out
  })()

  const exportRows = () => {
    const rows = []
    for (const a of assets) {
      const r = latest[a.id]
      rows.push({
        asset_id: a.id, name: a.name, type: a.asset_type, health: healthScore(a, r),
        ...Object.fromEntries(METRIC_KEYS.map((m) => [`${m}`, r?.[m] != null ? +r[m].toFixed(2) : ''])),
        timestamp: r ? new Date(r.ts).toISOString() : '',
      })
    }
    return rows
  }

  const pdfHtml = () => `<!DOCTYPE html><html><head><title>PetroSense AI daily report</title>
<style>body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:32px;font-size:12px}h1{font-size:20px;margin:0}h2{font-size:14px;margin:18px 0 6px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #cbd5e1;padding:4px 6px;text-align:left}th{background:#f1f5f9}.muted{color:#64748b}</style></head><body>
<h1>PetroSense AI · Daily plant report</h1><p class="muted">${new Date().toLocaleString()}</p>
<h2>KPIs</h2><table><tr><th>Uptime</th><th>MTBF</th><th>MTTR</th><th>Power now</th><th>Energy intensity</th><th>Cost / day</th></tr>
<tr><td>${kpis.uptime_pct}%</td><td>${kpis.mtbf_hours} h</td><td>${kpis.mttr_hours} h</td><td>${fmtNum(kpis.power_kw)} kW</td><td>${kpis.energy_intensity_kwh_per_m3 ?? '—'} kWh/m³</td><td>${fmtInr(kpis.cost_inr_per_day)}</td></tr></table>
<h2>Insights</h2><ul>${autoInsights.map((t) => `<li>${t}</li>`).join('')}</ul>
<h2>Assets</h2><table><tr><th>Asset</th><th>Name</th><th>Health</th>${METRIC_KEYS.map((m) => `<th>${METRICS[m].short} (${METRICS[m].unit})</th>`).join('')}</tr>
${exportRows().map((r) => `<tr><td>${r.asset_id}</td><td>${r.name}</td><td>${r.health ?? ''}</td>${METRIC_KEYS.map((m) => `<td>${r[m]}</td>`).join('')}</tr>`).join('')}</table>
<h2>Open alerts</h2><table><tr><th>Asset</th><th>Severity</th><th>Title</th><th>Created</th></tr>
${alerts.filter((a) => a.status !== 'resolved').map((a) => `<tr><td>${a.asset_id}</td><td>${a.severity}</td><td>${a.title}</td><td>${new Date(a.created_at).toLocaleString()}</td></tr>`).join('') || '<tr><td colspan="4">None</td></tr>'}</table>
<p class="muted">Tariff ₹${TARIFF_INR_PER_KWH}/kWh. Generated by PetroSense AI.</p></body></html>`

  return (
    <Stagger>
      <Item>
        <PageHeader title="Analytics & Reports" subtitle="Trends, week-over-week comparison, correlations and auto-generated insights. Export as CSV or PDF.">
          <SourceBadge source={source} />
          <button onClick={() => exportReport('csv', { rows: exportRows() })} className="btn btn-secondary">
            <Download size={14} /> CSV
          </button>
          <button onClick={() => exportReport('pdf', { html: pdfHtml() })} className="btn btn-primary">
            <FileText size={14} /> PDF report
          </button>
        </PageHeader>
      </Item>

      <Item className="mb-4">
        <Card className="flex flex-wrap items-end gap-3 p-4 text-xs text-slate-400">
          <span className="w-full text-sm font-semibold text-white md:w-auto md:pr-2">Compare two periods</span>
          {[['a_start', 'A from'], ['a_end', 'A to'], ['b_start', 'B from'], ['b_end', 'B to']].map(([k, l]) => (
            <label key={k} className="flex flex-col gap-1">
              {l}
              <input
                type="date" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                className="field font-mono"
              />
            </label>
          ))}
          <button
            disabled={!Object.values(draft).every(Boolean)}
            onClick={() => setPeriods({
              a_start: `${draft.a_start}T00:00:00Z`, a_end: `${draft.a_end}T23:59:59Z`,
              b_start: `${draft.b_start}T00:00:00Z`, b_end: `${draft.b_end}T23:59:59Z`,
            })}
            className="btn btn-primary"
          >
            Compare
          </button>
          {periods && <button onClick={() => setPeriods(null)} className="btn btn-secondary">Default</button>}
          <span className="ml-auto text-[11px]">{cmp ? 'From /api/analytics/history-compare' : 'Custom periods need the backend; showing the trend split'}</span>
        </Card>
      </Item>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {compare.map(([label, a, b, unit, lowerIsBetter]) => {
          const c = change(a, b)
          const fromZero = !b && a > 0 // nothing in the earlier period: a % change is meaningless
          const good = fromZero ? !lowerIsBetter : lowerIsBetter ? c <= 0 : c >= 0
          const Icon = c >= 0 || fromZero ? TrendingUp : TrendingDown
          return (
            <Item key={label}>
              <Card className="h-full p-4">
                <p className="text-xs text-slate-400">{label} · {periodLabel(A)}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-white">{fmtNum(a, unit === 'h' ? 1 : 0)} <span className="text-xs text-slate-500">{unit}</span></p>
                <p className="mt-1 flex items-center gap-1 text-xs" style={{ color: good ? '#34D399' : '#F87171' }}>
                  <Icon size={13} /> {fromZero ? `new (none in the previous period)` : `${c >= 0 ? '+' : ''}${c.toFixed(1)}% vs previous period`}
                </p>
                <p className="text-[11px] text-slate-500">{periodLabel(B)}: {fmtNum(b, unit === 'h' ? 1 : 0)} {unit}</p>
              </Card>
            </Item>
          )
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_380px]">
        <Item>
          <Card>
            <CardHeader title={`${points.length}-day trends`} subtitle="Daily energy, throughput and alert count" icon={ChartColumn} />
            <div className="px-2 pb-2"><TrendsChart points={points} /></div>
          </Card>
        </Item>
        <Item>
          <Card className="h-full">
            <CardHeader title="Auto-insights" subtitle="Written from the numbers on this page" icon={Sparkles} />
            <ul className="space-y-2.5 p-5">
              {autoInsights.map((t) => (
                <li key={t} className="flex gap-2.5 text-sm text-slate-300">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan" /> {t}
                </li>
              ))}
            </ul>
          </Card>
        </Item>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Item>
          <Card>
            <CardHeader
              title="Sensor correlation"
              subtitle={`Live window · ${history.length} readings`}
              right={
                <Select value={assetId} onChange={setAssetId} className="text-xs">
                  {assets.map((a) => <option key={a.id} value={a.id}>{a.id}</option>)}
                </Select>
              }
            />
            <div className="px-2 pb-2">{history.length > 5 && <CorrelationHeatmap history={history} metrics={metrics} />}</div>
          </Card>
        </Item>
        <Item>
          <Card>
            <CardHeader title="Day by day" subtitle={`Recent ${thisWeek.length} days vs the ${lastWeek.length} days before`} />
            <div className="px-2 pb-2">
              <EChart
                height={300}
                option={{
                  grid: { ...GRID, top: 36 },
                  legend: { ...LEGEND, top: 0 },
                  tooltip: { ...TOOLTIP, valueFormatter: (v) => `${fmtNum(v, 1)} MWh` },
                  xAxis: { type: 'category', data: thisWeek.map((p) => new Date(p.date).toLocaleDateString([], { weekday: 'short' })), ...AXIS },
                  yAxis: { type: 'value', scale: true, ...AXIS },
                  series: [
                    { type: 'bar', name: 'Earlier', data: lastWeek.map((p) => +(p.energy_kwh / 1000).toFixed(1)), itemStyle: { color: 'rgba(148,163,184,0.35)', borderRadius: [3, 3, 0, 0] } },
                    { type: 'bar', name: 'Recent', data: thisWeek.map((p) => +(p.energy_kwh / 1000).toFixed(1)), itemStyle: { color: '#22D3EE', borderRadius: [3, 3, 0, 0] } },
                  ],
                }}
              />
            </div>
          </Card>
        </Item>
      </div>
    </Stagger>
  )
}
