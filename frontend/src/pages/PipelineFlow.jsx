import { useMemo, useState } from 'react'
import { Droplets, Route } from 'lucide-react'
import EChart from '../components/EChart'
import { Card, CardHeader, Item, PageHeader, SourceBadge, Stagger, StatusBadge } from '../components/ui'
import { usePipeline } from '../data/queries'
import { openCopilot } from '../features/copilot/copilotBus'
import { AXIS, GRID, LEGEND, TOOLTIP } from '../lib/chartTheme'
import { fmtNum } from '../lib/format'
import { statusColor } from '../lib/severity'
import { useLive } from '../store/live'

const W = 760
const PIPE_Y = 46

// Static pipe diagram: the pipe is filled in its status colour; after a leak the fill is
// lighter (less flow reaches the outlet) and the leak position is marked.
function FlowPipe({ seg }) {
  const color = statusColor(seg.state === 'normal' ? 'ok' : seg.state)
  const leakX = seg.leak_position != null ? 40 + seg.leak_position * (W - 80) : null
  const end = W - 40
  return (
    <svg viewBox={`0 0 ${W} 92`} className="w-full">
      <rect x="40" y={PIPE_Y - 12} width={W - 80} height="24" rx="12" fill="#F1F5F9" stroke="#CBD5E1" />
      <rect x="44" y={PIPE_Y - 8} width={(leakX ?? end) - 44} height="16" rx="8" fill={color} opacity="0.75" />
      {leakX != null && <rect x={leakX} y={PIPE_Y - 8} width={end - 4 - leakX} height="16" rx="8" fill={color} opacity="0.3" />}
      {[40, end].map((x, i) => (
        <g key={x}>
          <rect x={x - 7} y={PIPE_Y - 18} width="14" height="36" rx="3" fill="#fff" stroke="#94A3B8" />
          <text x={x} y={PIPE_Y + 34} textAnchor="middle" fontSize="10" fill="#64748B">{i ? 'OUTLET' : 'INLET'}</text>
        </g>
      ))}
      {leakX != null && (
        <g>
          <line x1={leakX} x2={leakX} y1={PIPE_Y - 16} y2={PIPE_Y + 16} stroke="#FA5252" strokeWidth="2" />
          <circle cx={leakX} cy={PIPE_Y} r="5" fill="#FA5252" />
          <text x={leakX} y={PIPE_Y - 22} textAnchor="middle" fontSize="11" fill="#E03131" fontWeight="600">LEAK ~{Math.round(seg.leak_position * 100)}%</text>
        </g>
      )}
    </svg>
  )
}

function SegmentCard({ seg, selected, onSelect }) {
  const status = seg.state === 'normal' ? 'ok' : seg.state
  return (
    <Card className={`cursor-pointer p-4 ${selected ? 'ring-1 ring-indigo-500' : ''}`} glow={seg.state === 'leak' ? '#FA5252' : undefined} onClick={onSelect}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-slate-900"><span className="font-mono text-xs text-indigo-600">{seg.segment_id}</span> {seg.name}</p>
        </div>
        <StatusBadge status={status} label={seg.state === 'normal' ? 'Flowing normally' : undefined} />
      </div>
      <FlowPipe seg={seg} />
      <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
        {[
          ['Flow in', fmtNum(seg.flow_in, 0), 'm³/h'],
          ['Flow out', fmtNum(seg.flow_out, 0), 'm³/h'],
          ['Flow loss', fmtNum(seg.flow_loss_pct, 2), '%'],
          ['Pressure drop', fmtNum(seg.pressure_drop, 2), 'bar'],
        ].map(([l, v, u]) => (
          <div key={l}>
            <p className="text-slate-500">{l}</p>
            <p className="font-mono text-sm text-slate-900">{v} <span className="text-[10px] text-slate-500">{u}</span></p>
          </div>
        ))}
      </div>
      {seg.state === 'leak' && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            openCopilot({ question: `Possible leak on ${seg.segment_id} at about ${Math.round(seg.leak_position * 100)}% of its length. What should I do right now?`, assetId: seg.segment_id })
          }}
          className="btn btn-danger btn-sm mt-3"
        >
          <Droplets size={13} /> What do I do? Ask Copilot
        </button>
      )}
    </Card>
  )
}

// Pressure along the pipe: linear when healthy, with a step down at the leak
function PressureProfile({ segments }) {
  const option = useMemo(() => {
    const xs = Array.from({ length: 21 }, (_, i) => i * 5)
    return {
      grid: { ...GRID, top: 30, left: 44 },
      legend: { ...LEGEND, top: 0 },
      tooltip: { ...TOOLTIP, valueFormatter: (v) => `${v?.toFixed(2)} bar` },
      xAxis: { type: 'category', data: xs.map((x) => `${x}%`), name: 'position along segment', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: '#64748B', fontSize: 10 }, ...AXIS },
      yAxis: { type: 'value', scale: true, ...AXIS, name: 'bar', nameTextStyle: { color: '#64748B', fontSize: 10 } },
      series: segments.map((s, i) => {
        const color = ['#6366F1', '#FF922B', '#7048E8'][i % 3]
        const pin = s.inlet_pressure ?? 0
        const pout = s.outlet_pressure ?? 0
        const leak = s.leak_position
        const data = xs.map((x) => {
          const k = x / 100
          if (leak == null) return +(pin - (pin - pout) * k).toFixed(2)
          // gentle slope before the leak, steep drop after it
          const pLeak = pin - (pin - pout) * 0.25 * (k / leak)
          return +(k <= leak ? pLeak : pin - (pin - pout) * 0.25 - (pin - pout) * 0.75 * ((k - leak) / (1 - leak))).toFixed(2)
        })
        return {
          type: 'line', name: s.segment_id, data, smooth: 0.2, symbolSize: 4, lineStyle: { width: 2, color }, itemStyle: { color },
          markLine: leak != null ? { symbol: 'none', silent: true, data: [{ xAxis: `${Math.round((leak * 100) / 5) * 5}%`, lineStyle: { color: '#FA5252', type: 'dashed' }, label: { formatter: `leak ${s.segment_id}`, color: '#E03131', fontSize: 10 } }] } : undefined,
        }
      }),
    }
  }, [segments])
  return <EChart option={option} height={280} notMerge />
}

function FlowBalance({ segmentId }) {
  const history = useLive((s) => s.history[segmentId])
  const option = useMemo(() => {
    const rows = (history ?? []).slice(-150)
    return {
      grid: { ...GRID, top: 30 },
      legend: { ...LEGEND, top: 0 },
      tooltip: { ...TOOLTIP, valueFormatter: (v) => `${v?.toFixed(1)} m³/h` },
      xAxis: { type: 'time', ...AXIS, splitLine: { show: false }, axisLabel: { ...AXIS.axisLabel, formatter: '{HH}:{mm}' } },
      yAxis: { type: 'value', scale: true, ...AXIS },
      series: [
        { type: 'line', name: 'Inlet', showSymbol: false, data: rows.map((r) => [r.ts, r.inlet_flow ?? r.flow_rate]), lineStyle: { color: '#6366F1', width: 2 }, itemStyle: { color: '#6366F1' } },
        { type: 'line', name: 'Outlet', showSymbol: false, data: rows.map((r) => [r.ts, r.outlet_flow ?? r.flow_rate]), lineStyle: { color: '#F59F00', width: 2 }, itemStyle: { color: '#F59F00' }, areaStyle: { color: 'rgba(245,159,0,0.06)' } },
      ],
      animation: false,
    }
  }, [history])
  return <EChart option={option} height={280} notMerge />
}

export default function PipelineFlow() {
  const { data, source } = usePipeline()
  const segments = data.segments ?? []
  const [selected, setSelected] = useState(null)
  const current = selected ?? segments.find((s) => s.state === 'leak')?.segment_id ?? segments[0]?.segment_id
  const leaks = segments.filter((s) => s.state === 'leak').length

  return (
    <Stagger>
      <Item>
        <PageHeader title="Pipeline Flow Assurance" subtitle="Mass balance (flow in vs flow out) and the pressure profile locate a leak along each segment.">
          {leaks > 0 && <StatusBadge status="critical" label={`${leaks} leak${leaks > 1 ? 's' : ''} detected`} />}
          <SourceBadge source={source} />
        </PageHeader>
      </Item>
      <div className="space-y-4">
        {segments.map((s) => (
          <Item key={s.segment_id}><SegmentCard seg={s} selected={s.segment_id === current} onSelect={() => setSelected(s.segment_id)} /></Item>
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Item>
          <Card>
            <CardHeader title="Pressure profile" subtitle="Inlet → outlet. A sharp break marks the leak position." icon={Route} />
            <div className="px-2 pb-2"><PressureProfile segments={segments} /></div>
          </Card>
        </Item>
        <Item>
          <Card>
            <CardHeader title={`Flow balance · ${current ?? ''}`} subtitle="Inlet and outlet should overlap. A gap means product is lost." />
            <div className="px-2 pb-2">{current && <FlowBalance segmentId={current} />}</div>
          </Card>
        </Item>
      </div>
    </Stagger>
  )
}
