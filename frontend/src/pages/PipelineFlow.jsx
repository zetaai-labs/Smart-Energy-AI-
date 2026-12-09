import { useEffect, useMemo, useRef, useState } from 'react'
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
const N = 26

// Animated pipe: particles move at a speed proportional to flow; after a leak the
// particles thin out (less flow reaches the outlet).
function FlowPipe({ seg }) {
  const group = useRef(null)
  const speed = useRef(0)
  const state = seg.state
  const color = statusColor(state === 'normal' ? 'ok' : state)
  useEffect(() => {
    speed.current = (seg.flow_in ?? 0) / 8 // px per second
  }, [seg.flow_in])

  useEffect(() => {
    let raf
    let offset = 0
    let last = performance.now()
    const gap = W / N
    const step = (now) => {
      offset = (offset + ((now - last) / 1000) * speed.current) % gap
      last = now
      const dots = group.current?.children ?? []
      for (let i = 0; i < dots.length; i++) dots[i].setAttribute('cx', String(40 + ((i * gap + offset) % (W - 80))))
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])

  const leakX = seg.leak_position != null ? 40 + seg.leak_position * (W - 80) : null
  const outRatio = seg.flow_in ? seg.flow_out / seg.flow_in : 1
  return (
    <svg viewBox={`0 0 ${W} 92`} className="w-full">
      <defs>
        <linearGradient id={`pipe-${seg.segment_id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1e293b" />
          <stop offset="0.5" stopColor="#0f172a" />
          <stop offset="1" stopColor="#1e293b" />
        </linearGradient>
        <clipPath id={`clip-${seg.segment_id}`}><rect x="40" y={PIPE_Y - 13} width={W - 80} height="26" rx="13" /></clipPath>
      </defs>
      <rect x="40" y={PIPE_Y - 15} width={W - 80} height="30" rx="15" fill={`url(#pipe-${seg.segment_id})`} stroke={color} strokeOpacity="0.6" strokeWidth="1.5" style={{ filter: `drop-shadow(0 0 6px ${color}66)` }} />
      <g ref={group} clipPath={`url(#clip-${seg.segment_id})`}>
        {Array.from({ length: N }, (_, i) => {
          const x = 40 + i * (W / N)
          const faded = leakX != null && x > leakX
          return <circle key={i} cx={x} cy={PIPE_Y + ((i % 3) - 1) * 5} r={faded ? 2.2 * outRatio : 2.6} fill={color} opacity={faded ? 0.45 : 0.9} />
        })}
      </g>
      {[40, W - 40].map((x, i) => (
        <g key={x}>
          <rect x={x - 8} y={PIPE_Y - 20} width="16" height="40" rx="3" fill="#0B1120" stroke="rgba(255,255,255,0.2)" />
          <text x={x} y={PIPE_Y + 36} textAnchor="middle" fontSize="10" fill="#64748B">{i ? 'OUTLET' : 'INLET'}</text>
        </g>
      ))}
      {leakX != null && (
        <g>
          <circle cx={leakX} cy={PIPE_Y} r="16" fill="none" stroke="#EF4444" strokeWidth="2" className="blink" />
          <circle cx={leakX} cy={PIPE_Y} r="5" fill="#EF4444" />
          <path d={`M${leakX} ${PIPE_Y + 14} q -6 10 0 16 q 6 -6 0 -16`} fill="#EF4444" className="blink" />
          <text x={leakX} y={PIPE_Y - 22} textAnchor="middle" fontSize="11" fill="#FCA5A5" fontWeight="600">LEAK ~{Math.round(seg.leak_position * 100)}%</text>
        </g>
      )}
    </svg>
  )
}

function SegmentCard({ seg, selected, onSelect }) {
  const status = seg.state === 'normal' ? 'ok' : seg.state
  return (
    <Card className={`cursor-pointer p-4 transition ${selected ? 'ring-1 ring-cyan/40' : ''}`} glow={seg.state === 'leak' ? '#EF4444' : undefined} onClick={onSelect}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-white"><span className="font-mono text-xs text-cyan">{seg.segment_id}</span> {seg.name}</p>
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
            <p className="font-mono text-sm text-white">{v} <span className="text-[10px] text-slate-500">{u}</span></p>
          </div>
        ))}
      </div>
      {seg.state === 'leak' && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            openCopilot({ question: `Possible leak on ${seg.segment_id} at about ${Math.round(seg.leak_position * 100)}% of its length. What should I do right now?`, assetId: seg.segment_id })
          }}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-critical px-3 py-1.5 text-xs font-semibold text-white"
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
        const color = ['#22D3EE', '#3B82F6', '#A78BFA'][i % 3]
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
          markLine: leak != null ? { symbol: 'none', silent: true, data: [{ xAxis: `${Math.round((leak * 100) / 5) * 5}%`, lineStyle: { color: '#EF4444', type: 'dashed' }, label: { formatter: `leak ${s.segment_id}`, color: '#FCA5A5', fontSize: 10 } }] } : undefined,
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
        { type: 'line', name: 'Inlet', showSymbol: false, data: rows.map((r) => [r.ts, r.inlet_flow ?? r.flow_rate]), lineStyle: { color: '#22D3EE', width: 2 }, itemStyle: { color: '#22D3EE' } },
        { type: 'line', name: 'Outlet', showSymbol: false, data: rows.map((r) => [r.ts, r.outlet_flow ?? r.flow_rate]), lineStyle: { color: '#F59E0B', width: 2 }, itemStyle: { color: '#F59E0B' }, areaStyle: { color: 'rgba(245,158,11,0.06)' } },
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
