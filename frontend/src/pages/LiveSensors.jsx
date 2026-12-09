import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Activity } from 'lucide-react'
import EChart from '../components/EChart'
import { Card, CardHeader, EmptyState, Item, PageHeader, Segmented, Select, Stagger, StatusDot } from '../components/ui'
import { METRICS, METRIC_KEYS, metricLevel, thresholds } from '../data/assets'
import { assetStatus } from '../data/derive'
import { AXIS, GRID, TOOLTIP } from '../lib/chartTheme'
import { fmtNum } from '../lib/format'
import { statusColor } from '../lib/severity'
import { useLive } from '../store/live'

const WINDOWS = [{ id: '60', label: '60 s' }, { id: '300', label: '5 min' }, { id: '600', label: '10 min' }]
const EMPTY = []

function StreamChart({ asset, metric, history, windowSec }) {
  const option = useMemo(() => {
    const t = thresholds(asset, metric)
    const now = history.length ? history[history.length - 1].ts : 0
    const data = history.filter((r) => r.ts >= now - windowSec * 1000).map((r) => [r.ts, r[metric]])
    const values = data.map((d) => d[1]).filter((v) => v != null)
    const color = statusColor(metricLevel(asset, metric, values[values.length - 1]))
    let min = Math.min(...values, t?.base ?? Infinity)
    let max = Math.max(...values, t?.warn ?? -Infinity)
    const pad = (max - min) * 0.15 || Math.abs(max) * 0.05 || 1
    min -= pad
    max += pad
    const areas = []
    if (t) {
      areas.push([{ yAxis: t.warn, itemStyle: { color: 'rgba(245,158,11,0.08)' } }, { yAxis: t.crit }])
      areas.push([{ yAxis: t.crit, itemStyle: { color: 'rgba(239,68,68,0.10)' } }, { yAxis: Math.max(max, t.crit * 1.2) }])
      if (t.lowWarn != null) {
        areas.push([{ yAxis: t.lowCrit, itemStyle: { color: 'rgba(245,158,11,0.08)' } }, { yAxis: t.lowWarn }])
      }
    }
    return {
      grid: GRID,
      tooltip: { ...TOOLTIP, valueFormatter: (v) => `${fmtNum(v, METRICS[metric].digits)} ${METRICS[metric].unit}` },
      xAxis: { type: 'time', min: now - windowSec * 1000, max: now, ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, formatter: '{HH}:{mm}:{ss}' } },
      yAxis: { type: 'value', min: +min.toFixed(2), max: +max.toFixed(2), ...AXIS, axisLabel: { ...AXIS.axisLabel, formatter: (v) => fmtNum(v, METRICS[metric].digits > 1 ? 1 : 0) } },
      series: [
        {
          type: 'line', name: METRICS[metric].label, data, showSymbol: false, smooth: 0.3,
          lineStyle: { width: 2, color }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${color}55` }, { offset: 1, color: `${color}00` }] } },
          markArea: { silent: true, data: areas },
          markLine: t ? {
            silent: true, symbol: 'none',
            data: [
              { yAxis: t.base, lineStyle: { color: 'rgba(148,163,184,0.5)', type: 'dashed' }, label: { formatter: 'normal', color: '#64748B', fontSize: 10 } },
              { yAxis: t.warn, lineStyle: { color: '#F59E0B', type: 'dotted' }, label: { formatter: 'warn', color: '#F59E0B', fontSize: 10 } },
              { yAxis: t.crit, lineStyle: { color: '#EF4444', type: 'dotted' }, label: { formatter: 'critical', color: '#EF4444', fontSize: 10 } },
            ],
          } : undefined,
        },
      ],
      animation: false,
    }
  }, [asset, metric, history, windowSec])
  return <EChart option={option} height={210} notMerge />
}

function GaugeCard({ asset, metric, value }) {
  const t = thresholds(asset, metric)
  const option = useMemo(() => {
    const max = t ? t.crit * 1.25 : (value ?? 1) * 1.5
    const min = t?.lowCrit != null ? Math.max(0, t.lowCrit * 0.8) : 0
    const k = (v) => (v - min) / (max - min)
    const stops = t
      ? [
          ...(t.lowCrit != null ? [[k(t.lowCrit), '#EF4444'], [k(t.lowWarn), '#F59E0B']] : []),
          [k(t.warn), '#10B981'], [k(t.crit), '#F59E0B'], [1, '#EF4444'],
        ]
      : [[1, '#22D3EE']]
    return {
      series: [{
        type: 'gauge', min: +min.toFixed(1), max: +max.toFixed(1), startAngle: 215, endAngle: -35, radius: '95%', center: ['50%', '58%'],
        axisLine: { lineStyle: { width: 10, color: stops } },
        pointer: { width: 4, length: '60%', itemStyle: { color: '#E2E8F0' } },
        axisTick: { show: false }, splitLine: { length: 8, lineStyle: { color: 'rgba(255,255,255,0.2)' } },
        axisLabel: { show: false },
        anchor: { show: true, size: 8, itemStyle: { color: '#E2E8F0' } },
        detail: { valueAnimation: true, offsetCenter: [0, '42%'], fontSize: 18, color: '#fff', fontFamily: 'JetBrains Mono Variable, monospace', formatter: (v) => fmtNum(v, METRICS[metric].digits) },
        data: [{ value: value == null ? 0 : +value.toFixed(METRICS[metric].digits) }],
      }],
    }
  }, [t, value, metric])
  return (
    <Card className="p-3">
      <p className="flex items-center justify-between text-xs text-slate-400">
        {METRICS[metric].label}
        <span className="text-[10px] text-slate-500">{METRICS[metric].unit}</span>
      </p>
      <EChart option={option} height={140} />
    </Card>
  )
}

export default function LiveSensors() {
  const [params, setParams] = useSearchParams()
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const assetId = params.get('asset') || assets[0]?.id
  const windowSec = Number(params.get('window') || 60)
  const asset = assets.find((a) => a.id === assetId) ?? assets[0]
  const history = useLive((s) => s.history[asset.id] ?? EMPTY)
  const reading = latest[asset.id]
  const available = METRIC_KEYS.filter((m) => asset.baseline?.[m] != null)
  const selected = (params.get('metrics')?.split(',') ?? available).filter((m) => available.includes(m))

  const update = (patch) => setParams((p) => {
    const next = new URLSearchParams(p)
    for (const [k, v] of Object.entries(patch)) next.set(k, v)
    return next
  }, { replace: true })
  const toggleMetric = (m) => {
    const list = selected.includes(m) ? selected.filter((x) => x !== m) : [...selected, m]
    update({ metrics: list.join(',') })
  }

  return (
    <Stagger>
      <Item>
        <PageHeader title="Live Sensors" subtitle="Readings stream in every 2 seconds. Amber band = warning zone, red band = critical zone.">
          <Select value={asset.id} onChange={(v) => update({ asset: v, metrics: '' })}>
            {assets.map((a) => <option key={a.id} value={a.id}>{a.id} · {a.name}</option>)}
          </Select>
          <Segmented value={String(windowSec)} onChange={(v) => update({ window: v })} options={WINDOWS} />
        </PageHeader>
      </Item>

      <Item className="mb-4 flex flex-wrap gap-2">
        {available.map((m) => {
          const on = selected.includes(m)
          const level = metricLevel(asset, m, reading?.[m])
          return (
            <button
              key={m}
              onClick={() => toggleMetric(m)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${on ? 'border-cyan/40 bg-cyan/10 text-white' : 'border-white/10 text-slate-400 hover:text-slate-200'}`}
            >
              <StatusDot status={level} size={6} />
              {METRICS[m].label}
              <span className="font-mono text-slate-300">{fmtNum(reading?.[m], METRICS[m].digits)}</span>
            </button>
          )
        })}
      </Item>

      <Item className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {available.map((m) => <GaugeCard key={m} asset={asset} metric={m} value={reading?.[m]} />)}
      </Item>

      {!history.length ? (
        <Card><EmptyState icon={Activity} title="Waiting for the first readings…">The stream starts within 2 seconds.</EmptyState></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {selected.map((m) => (
            <Item key={m}>
              <Card>
                <CardHeader
                  title={`${METRICS[m].label} · ${asset.id}`}
                  subtitle={`Last ${windowSec >= 60 ? windowSec / 60 : windowSec} ${windowSec >= 60 ? 'min' : 's'}`}
                  right={<span className="font-mono text-lg" style={{ color: statusColor(metricLevel(asset, m, reading?.[m])) }}>{fmtNum(reading?.[m], METRICS[m].digits)} <span className="text-xs text-slate-500">{METRICS[m].unit}</span></span>}
                />
                <div className="px-2 pb-2"><StreamChart asset={asset} metric={m} history={history} windowSec={windowSec} /></div>
              </Card>
            </Item>
          ))}
        </div>
      )}

      <Item className="mt-4">
        <Card className="overflow-x-auto">
          <CardHeader title="All assets now" />
          <table className="mt-2 w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500">
                <th className="px-5 py-2 font-medium">Asset</th>
                {METRIC_KEYS.map((m) => <th key={m} className="px-3 py-2 text-right font-medium">{METRICS[m].short} <span className="normal-case">({METRICS[m].unit})</span></th>)}
              </tr>
            </thead>
            <tbody>
              {assets.map((a) => (
                <tr key={a.id} onClick={() => update({ asset: a.id, metrics: '' })} className={`cursor-pointer border-t border-white/[0.04] hover:bg-white/[0.03] ${a.id === asset.id ? 'bg-cyan/5' : ''}`}>
                  <td className="px-5 py-2"><span className="flex items-center gap-2"><StatusDot status={assetStatus(a, latest[a.id])} size={6} /><span className="font-mono text-xs text-cyan">{a.id}</span></span></td>
                  {METRIC_KEYS.map((m) => {
                    const v = latest[a.id]?.[m]
                    const level = metricLevel(a, m, v)
                    return <td key={m} className="px-3 py-2 text-right font-mono text-xs" style={{ color: level === 'ok' ? '#CBD5E1' : statusColor(level) }}>{fmtNum(v, METRICS[m].digits)}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Item>
    </Stagger>
  )
}
