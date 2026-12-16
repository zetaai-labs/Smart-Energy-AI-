import { useEffect, useMemo, useState } from 'react'
import { Flame, IndianRupee, Lightbulb, TrendingUp, Zap } from 'lucide-react'
import EChart from '../components/EChart'
import { Card, CardHeader, CountUp, EmptyState, Item, PageHeader, Segmented, SourceBadge, Stagger, StatCard } from '../components/ui'
import { useEnergyInsights, useForecast } from '../data/queries'
import { openCopilot } from '../features/copilot/copilotBus'
import { AXIS, GRID, LEGEND, TOOLTIP } from '../lib/chartTheme'
import { fmtInr, fmtNum, shortDateTime } from '../lib/format'
import { parseTime } from '../lib/api'

const HORIZONS = [{ id: '1d', label: '24 h' }, { id: '3d', label: '3 days' }, { id: '7d', label: '7 days' }]
const ts = (v) => parseTime(v).getTime()

function ForecastChart({ f, horizonHours }) {
  const option = useMemo(() => {
    const points = (f.points ?? []).slice(0, horizonHours)
    const lower = points.map((p) => [ts(p.ds), p.yhat_lower])
    const band = points.map((p) => [ts(p.ds), +(p.yhat_upper - p.yhat_lower).toFixed(1)])
    const peak = points.reduce((m, p) => (!m || p.yhat > m.yhat ? p : m), null)
    const end = points.length ? ts(points[points.length - 1].ds) : 0
    // Only measured values from the 48 h before the forecast starts. Older ones (e.g. the
    // model's training data) left a week-long gap in the chart and are not "measured now".
    const start = points.length ? ts(points[0].ds) : Infinity
    const actual = (f.actual ?? []).filter((p) => ts(p.ds) >= start - 48 * 3600_000)
    return {
      grid: { ...GRID, top: 36, left: 56 },
      legend: { ...LEGEND, top: 0, data: ['Actual', 'Forecast', 'Confidence band'] },
      tooltip: { ...TOOLTIP, valueFormatter: (v) => (v == null ? '—' : `${fmtNum(v)} kW`) },
      xAxis: { type: 'time', ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, formatter: '{dd} {MMM}\n{HH}:{mm}' } },
      yAxis: { type: 'value', scale: true, ...AXIS, name: 'kW', nameTextStyle: { color: '#64748B', fontSize: 10 } },
      dataZoom: [{ type: 'inside' }],
      series: [
        { type: 'line', name: 'band-base', data: lower, stack: 'band', symbol: 'none', lineStyle: { opacity: 0 }, tooltip: { show: false } },
        { type: 'line', name: 'Confidence band', data: band, stack: 'band', symbol: 'none', lineStyle: { opacity: 0 }, areaStyle: { color: 'rgba(255,146,43,0.18)' }, itemStyle: { color: 'rgba(255,146,43,0.5)' }, tooltip: { show: false } },
        {
          type: 'line', name: 'Forecast', data: points.map((p) => [ts(p.ds), p.yhat]), symbol: 'none', smooth: 0.3,
          lineStyle: { color: '#FF922B', width: 2, type: 'dashed' }, itemStyle: { color: '#FF922B' },
          markArea: {
            silent: true,
            itemStyle: { color: 'rgba(250,82,82,0.10)' },
            data: (f.peak_warnings ?? []).filter((w) => ts(w.start) <= end).map((w) => [{ xAxis: ts(w.start) - 1800_000 }, { xAxis: ts(w.end) + 1800_000 }]),
            // no per-window label: windows next to each other made "peakpeak"; the subtitle explains the shading
            label: { show: false },
          },
          markPoint: peak ? {
            symbol: 'pin', symbolSize: 42, itemStyle: { color: '#FA5252' },
            label: { color: '#fff', fontSize: 9, formatter: () => `${Math.round(peak.yhat)}` },
            data: [{ coord: [ts(peak.ds), peak.yhat], name: 'Peak' }],
          } : undefined,
          markLine: f.peak_threshold_kw ? { symbol: 'none', silent: true, data: [{ yAxis: f.peak_threshold_kw, lineStyle: { color: '#FA5252', type: 'dotted' }, label: { formatter: 'peak limit', position: 'insideEndTop', color: '#E03131', fontSize: 10 } }] } : undefined,
        },
        { type: 'line', name: 'Actual', data: actual.map((p) => [ts(p.ds), p.y]), symbol: 'none', smooth: 0.3, lineStyle: { color: '#6366F1', width: 2 }, itemStyle: { color: '#6366F1' }, areaStyle: { color: 'rgba(99,102,241,0.07)' } },
      ],
    }
  }, [f, horizonHours])
  return <EChart option={option} height={360} notMerge />
}

// Rupees that would be saved so far today if the waste found right now were fixed
function SavedCounter({ perDay }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const midnight = new Date(now)
  midnight.setHours(0, 0, 0, 0)
  const sofar = (perDay * (now - midnight.getTime())) / 86400_000
  return <span className="font-mono tabular">{fmtInr(sofar)}</span>
}

function TopConsumers({ consumers }) {
  const option = useMemo(() => ({
    grid: { left: 90, right: 40, top: 8, bottom: 8 },
    tooltip: { ...TOOLTIP, trigger: 'item', valueFormatter: (v) => `${fmtNum(v)} kW` },
    xAxis: { type: 'value', show: false },
    yAxis: { type: 'category', inverse: true, data: consumers.map((c) => c.asset_id), ...AXIS, axisLine: { show: false } },
    series: [{
      type: 'bar', data: consumers.map((c) => c.power_kw), barWidth: 14,
      itemStyle: { borderRadius: 7, color: '#6366F1' },
      label: { show: true, position: 'right', color: '#475569', fontSize: 11, formatter: (p) => `${fmtNum(p.value)} kW` },
    }],
  }), [consumers])
  return <EChart option={option} height={150} />
}

export default function Energy() {
  const [horizon, setHorizon] = useState('7d')
  const { data: f, source } = useForecast('7d')
  const { data: insights, source: insightSource } = useEnergyInsights()
  const hours = { '1d': 24, '3d': 72, '7d': 168 }[horizon]
  const points = (f.points ?? []).slice(0, hours)
  const energy = points.reduce((s, p) => s + p.yhat, 0)
  const tariff = f.summary?.tariff_inr_per_kwh ?? 8.5
  const peak = points.reduce((m, p) => (!m || p.yhat > m.yhat ? p : m), null)
  const perDay = insights.potential_savings_inr_per_day ?? 0

  return (
    <Stagger>
      <Item>
        <PageHeader title="Energy & Forecast" subtitle="Next-week load forecast with confidence band, peak warnings, and where energy is being wasted right now.">
          <Segmented value={horizon} onChange={setHorizon} options={HORIZONS} />
          <SourceBadge source={source} />
        </PageHeader>
      </Item>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard icon={Zap} tint="indigo" label="Average load" value={fmtNum(points.length ? energy / points.length : null)} unit="kW" sub="over the horizon" />
        <StatCard icon={TrendingUp} tint="rose" label="Peak expected" value={fmtNum(peak?.yhat)} unit="kW" sub={peak ? shortDateTime(parseTime(peak.ds)) : ''} />
        <StatCard icon={Flame} tint="peach" label="Energy" value={fmtNum(energy / 1000, 1)} unit="MWh" sub="forecast total" />
        <StatCard icon={IndianRupee} tint="mint" label="Forecast cost" value={fmtInr(energy * tariff)} sub={`at ₹${tariff}/kWh`} />
        <StatCard icon={Lightbulb} tint="violet" label="Model error (MAPE)" value={fmtNum(f.mape, 1)} unit="%" sub={f.model_version ? `model ${f.model_version}` : 'lower is better'} />
      </div>

      <Item className="mt-4">
        <Card>
          <CardHeader
            title="Plant load: actual vs forecast"
            subtitle="Solid = measured · dashed = forecast · shaded red = peak warning window"
            right={(f.peak_warnings ?? []).length ? <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-600">{f.peak_warnings.length} peak window{f.peak_warnings.length > 1 ? 's' : ''}</span> : null}
          />
          <div className="px-2 pb-2"><ForecastChart f={f} horizonHours={hours} /></div>
          {(f.peak_warnings ?? []).slice(0, 3).map((w) => (
            <p key={w.start} className="border-t border-slate-200 px-5 py-2 text-xs text-[#E03131]">
              ⚠ {w.message ?? `Peak up to ${fmtNum(w.max_kw)} kW`} · {shortDateTime(parseTime(w.start))}
            </p>
          ))}
        </Card>
      </Item>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Item>
          <Card className="h-full p-5" glow={perDay > 0 ? '#12B886' : undefined}>
            <p className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-600">Money you can save <SourceBadge source={insightSource} /></p>
            <p className="mt-3 font-mono text-4xl font-semibold text-[#12B886]">₹<CountUp value={perDay} /><span className="text-base text-slate-500"> / day</span></p>
            <p className="mt-1 text-xs text-slate-500">≈ {fmtInr(perDay * 30)} per month if the waste below is fixed</p>
            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              Lost so far today: <span className="text-base text-slate-900"><SavedCounter perDay={perDay} /></span>
            </div>
          </Card>
        </Item>
        <Item className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader title="Energy waste detected" subtitle="High power while flow did not increase" icon={Flame} />
            {!insights.waste?.length ? (
              <EmptyState icon={Lightbulb} title="No waste detected right now">Inject an energy spike in Demo Mode to see this react.</EmptyState>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                {insights.waste.map((w) => (
                  <div key={w.asset_id} className="rounded-xl border border-[#F59F00]/30 bg-[#F59F00]/[0.06] p-3">
                    <p className="text-sm font-medium text-slate-900"><span className="font-mono text-xs text-indigo-600">{w.asset_id}</span> {w.name}</p>
                    <p className="mt-1 text-xs text-slate-600">{w.reason}</p>
                    <div className="mt-2 flex items-end justify-between">
                      <p className="font-mono text-lg text-[#E67700]">+{fmtNum(w.excess_kw)} kW</p>
                      <p className="text-xs text-slate-600">{fmtInr(w.cost_inr_per_day)}/day</p>
                    </div>
                    <button
                      onClick={() => openCopilot({ question: `${w.asset_id} uses ${fmtNum(w.excess_kw)} kW more than normal for its load. What could cause this and how do we fix it?`, assetId: w.asset_id })}
                      className="btn btn-accent btn-sm mt-3"
                    >
                      Ask Copilot how to fix →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Item>
      </div>

      <Item className="mt-4">
        <Card>
          <CardHeader title="Top energy consumers (now)" subtitle={`Total ${fmtNum(insights.total_kw)} kW`} icon={Zap} />
          <div className="px-3 pb-3"><TopConsumers consumers={insights.top_consumers ?? []} /></div>
        </Card>
      </Item>
    </Stagger>
  )
}
