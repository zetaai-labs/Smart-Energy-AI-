import { useEffect, useMemo, useState } from 'react'
import { BadgeCheck, Bot, CalendarClock, HelpCircle, Wrench } from 'lucide-react'
import EChart from '../components/EChart'
import { Card, CardHeader, EmptyState, Item, PageHeader, Ring, SourceBadge, Stagger, StatusBadge } from '../components/ui'
import { METRICS } from '../data/assets'
import { useMaintenance, useModelMetrics } from '../data/queries'
import { openCopilot } from '../features/copilot/copilotBus'
import { fmtHours } from '../lib/format'
import { statusColor } from '../lib/severity'
import { useLive } from '../store/live'

const RISK_ORDER = { critical: 0, high: 1, medium: 2, low: 3 }
const MAX_RUL = 720

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

function RulRing({ p }) {
  const now = useNow()
  const [anchor] = useState(() => Date.now())
  const left = Math.max(0, p.rul_hours * 3600 - (now - anchor) / 1000)
  const h = Math.floor(left / 3600)
  const m = Math.floor((left % 3600) / 60)
  const s = Math.floor(left % 60)
  const color = statusColor(p.risk === 'low' ? 'ok' : p.risk)
  return (
    <Ring value={Math.min(p.rul_hours, MAX_RUL)} max={MAX_RUL} size={200} stroke={14} color={color}>
      <span className="text-[10px] uppercase tracking-[0.2em] text-slate-500">remaining life</span>
      {p.rul_capped ? (
        <span className="font-mono text-3xl font-semibold text-slate-900">30 d+</span>
      ) : (
        <span className="font-mono text-2xl font-semibold tabular text-slate-900">
          {String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
        </span>
      )}
      <span className="text-xs text-slate-500">{fmtHours(p.rul_hours)}</span>
    </Ring>
  )
}

function FailureGauge({ prob }) {
  const option = useMemo(() => ({
    series: [{
      type: 'gauge', min: 0, max: 100, startAngle: 200, endAngle: -20, radius: '100%', center: ['50%', '62%'],
      axisLine: { lineStyle: { width: 14, color: [[0.25, '#12B886'], [0.5, '#F59F00'], [0.75, '#FD7E14'], [1, '#FA5252']] } },
      progress: { show: false },
      pointer: { width: 5, length: '58%', itemStyle: { color: '#1E293B' } },
      anchor: { show: true, size: 10, itemStyle: { color: '#1E293B' } },
      axisTick: { show: false }, splitLine: { show: false },
      axisLabel: { color: '#64748B', fontSize: 10, distance: -36, formatter: (v) => (v % 25 === 0 ? `${v}` : '') },
      detail: { offsetCenter: [0, '30%'], fontSize: 26, color: '#0F172A', formatter: '{value}%' },
      title: { offsetCenter: [0, '55%'], color: '#64748B', fontSize: 11 },
      data: [{ value: Math.round(prob * 100), name: 'failure risk · next 24 h' }],
    }],
  }), [prob])
  return <EChart option={option} height={200} />
}

// SHAP-style bars: what pushes the failure risk up (red) or down (green)
function WhyBars({ reasons: raw }) {
  const reasons = raw.map((r) => ({ ...r, impact: Number(r.impact) || 0 }))
  const max = Math.max(0.01, ...reasons.map((r) => Math.abs(r.impact)))
  return (
    <div className="space-y-2.5">
      {reasons.map((r) => (
        <div key={r.feature ?? r.text}>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-700">
              {METRICS[r.feature]?.label ?? (r.feature ? r.feature.replaceAll('_', ' ') : 'Overall')}
              {r.kind === 'safety limit' && <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">safety limit</span>}
            </span>
            <span className="font-mono" style={{ color: r.impact > 0 ? '#FA5252' : '#12B886' }}>{r.impact > 0 ? '+' : ''}{r.impact.toFixed(3)}</span>
          </div>
          <div className="relative mt-1 h-2 rounded-full bg-slate-100">
            <div
              className="absolute top-0 h-2 rounded-full"
              style={{
                width: `${(Math.abs(r.impact) / max) * 50}%`,
                left: r.impact >= 0 ? '50%' : `${50 - (Math.abs(r.impact) / max) * 50}%`,
                background: r.impact >= 0 ? '#FA5252' : '#12B886',
              }}
            />
            <div className="absolute left-1/2 top-[-2px] h-3 w-px bg-slate-400" />
          </div>
          {r.text && <p className="mt-0.5 text-[11px] text-slate-500">{r.text}</p>}
        </div>
      ))}
    </div>
  )
}

function Schedule({ predictions, onPick }) {
  const now = useNow(60_000)
  const span = 7 * 86400_000
  const days = Array.from({ length: 8 }, (_, i) => new Date(now + i * 86400_000))
  const items = predictions
    .filter((p) => p.recommendation?.window_start)
    .map((p) => ({ p, start: new Date(p.recommendation.window_start).getTime(), end: new Date(p.recommendation.window_end).getTime() }))
  const routine = predictions.filter((p) => !p.recommendation?.window_start).map((p, i) => ({ p, start: now + (2 + i * 0.6) * 86400_000, end: now + (2.25 + i * 0.6) * 86400_000, routine: true }))
  const rows = [...items, ...routine].sort((a, b) => a.start - b.start)
  const pct = (t) => `${Math.max(0, Math.min(100, ((t - now) / span) * 100))}%`

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px] px-5 pb-4">
        <div className="relative ml-24 flex h-6 text-[10px] text-slate-500">
          {days.slice(0, 7).map((d, i) => (
            <span key={i} className="absolute" style={{ left: `${(i / 7) * 100}%` }}>{d.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</span>
          ))}
        </div>
        <div className="space-y-1.5">
          {rows.map(({ p, start, end, routine: r }) => {
            const color = r ? '#64748B' : statusColor(p.risk)
            return (
              <button key={p.asset_id} onClick={() => onPick(p.asset_id)} className="flex w-full items-center text-left">
                <span className="w-24 shrink-0 font-mono text-xs text-slate-600">{p.asset_id}</span>
                <div className="relative h-7 flex-1 rounded-md bg-slate-50">
                  {days.slice(1, 7).map((_, i) => <span key={i} className="absolute top-0 h-full w-px bg-slate-200" style={{ left: `${((i + 1) / 7) * 100}%` }} />)}
                  <div
                    className="absolute top-1 flex h-5 items-center overflow-hidden whitespace-nowrap rounded px-2 text-[10px] font-medium text-slate-900"
                    style={{ left: pct(start), width: `max(calc(${pct(end)} - ${pct(start)}), 96px)`, background: `${color}40`, border: `1px solid ${color}` }}
                  >
                    {r ? 'Routine check' : p.recommendation.priority}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function MachineCard({ p, name, active, onClick }) {
  const color = statusColor(p.risk === 'low' ? 'ok' : p.risk)
  return (
    <button
      onClick={onClick}
      className={`glass flex items-center gap-4 rounded-[20px] p-4 text-left hover:bg-slate-50 ${active ? 'ring-2 ring-indigo-400' : ''}`}
      style={p.risk === 'critical' || p.risk === 'high' ? { borderColor: color } : undefined}
    >
      <Ring value={Math.min(p.rul_hours, MAX_RUL)} max={MAX_RUL} size={68} stroke={7} color={color} track="#EEF0F6">
        <span className="text-[11px] font-bold text-slate-900">{p.rul_capped ? '30d+' : fmtHours(p.rul_hours)}</span>
      </Ring>
      <div className="min-w-0">
        <p className="text-xs font-bold text-indigo-600">{p.asset_id}</p>
        <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
        <p className="mt-1 flex items-center gap-2"><span className="text-lg font-bold tabular" style={{ color }}>{Math.round(p.failure_prob * 100)}%</span><span className="rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize" style={{ background: `${color}1a`, color }}>{p.risk} risk</span></p>
      </div>
    </button>
  )
}

const pct = (v, digits = 1) => (v == null ? '–' : `${(v * 100).toFixed(digits)}%`)

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
      <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg font-semibold text-slate-900">{value}</p>
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
    </div>
  )
}

// Day 8: model card from GET /api/ml/metrics
function ModelCard({ m }) {
  const fm = m.maintenance.failure_model
  const rf = m.maintenance.compared_with?.random_forest
  const fc = m.forecast
  const live = fc.live_check
  const ai4i = m.ai4i_baseline
  const ai4iBest = ai4i?.available ? ai4i.models?.[ai4i.best]?.tuned_threshold : null
  return (
    <Card>
      <CardHeader title="Model card" subtitle={`Failure model ${m.maintenance.version} · forecast ${fc.version}`} icon={BadgeCheck} />
      <div className="grid grid-cols-2 gap-3 p-5 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Failure F1" value={fm.f1?.toFixed(3) ?? '–'} hint={`XGBoost${rf ? ` · RF ${rf.f1?.toFixed(3)}` : ''}`} />
        <Stat label="Precision / recall" value={`${pct(fm.precision, 0)} / ${pct(fm.recall, 0)}`} hint={`threshold ${fm.threshold}`} />
        <Stat label="ROC AUC" value={fm.roc_auc?.toFixed(3) ?? '–'} hint={fm.events ? `${fm.events.failures_warned}/${fm.events.failures_in_test} test failures warned` : null} />
        <Stat label="RUL error (MAE)" value={`${m.maintenance.rul_model.mae_h_all} h`} hint={`${m.maintenance.rul_model.mae_h_last_72h} h in the last 72 h`} />
        <Stat label="Forecast MAPE" value={`${fc.mape_7d_holdout_pct}%`} hint={live?.mape_pct != null ? `live 7 d: ${live.mape_pct}%` : 'on a 7-day holdout'} />
        <Stat label="AI4I 2020 check" value={ai4iBest ? `F1 ${ai4iBest.f1?.toFixed(3)}` : '–'} hint={ai4iBest ? `public dataset · ${ai4i.best}` : 'not run'} />
      </div>
      <p className="px-5 pb-4 text-[11px] text-slate-500">
        Trained on simulated run-to-failure data ({m.maintenance.training_data?.rows?.toLocaleString()} rows). Hard safety limits from {m.maintenance.safety_limits.source} override the model when a reading crosses a critical limit.
      </p>
    </Card>
  )
}

export default function Maintenance() {
  const metrics = useModelMetrics()
  const { data, source, simulatedOverlay } = useMaintenance()
  const assets = useLive((s) => s.assets)
  const predictions = useMemo(
    () => [...(data.predictions ?? [])].sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || b.failure_prob - a.failure_prob),
    [data],
  )
  const [picked, setPicked] = useState(null)
  const p = predictions.find((x) => x.asset_id === picked) ?? predictions[0]
  const asset = assets.find((a) => a.id === p?.asset_id)

  if (!p) {
    return <Card><EmptyState icon={Wrench} title="No predictions yet">Waiting for live readings…</EmptyState></Card>
  }

  return (
    <Stagger>
      <Item>
        <PageHeader title="Predictive Maintenance" subtitle="Failure risk in the next 24 h, remaining useful life (RUL), and why the model thinks so.">
          {simulatedOverlay && <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-rose-600">+ simulated fault</span>}
          {data.model_version && source === 'api' && <span className="text-[11px] text-slate-500">model {data.model_version}</span>}
          <SourceBadge source={source} />
        </PageHeader>
      </Item>

      <Item className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {predictions.map((x) => (
          <MachineCard key={x.asset_id} p={x} name={assets.find((a) => a.id === x.asset_id)?.name} active={x.asset_id === p.asset_id} onClick={() => setPicked(x.asset_id)} />
        ))}
      </Item>

      <div className="grid gap-4 lg:grid-cols-3">
        <Item>
          <Card className="flex h-full flex-col items-center justify-center gap-3 p-5">
            <p className="self-start text-sm font-semibold text-slate-900">{asset?.name ?? p.asset_id}</p>
            <RulRing key={p.asset_id} p={p} />
            <StatusBadge status={p.risk === 'low' ? 'ok' : p.risk} label={`${p.risk[0].toUpperCase()}${p.risk.slice(1)} risk`} />
          </Card>
        </Item>
        <Item>
          <Card className="h-full p-4">
            <p className="text-sm font-semibold text-slate-900">Failure probability</p>
            <FailureGauge prob={p.failure_prob} />
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Recommendation · {p.recommendation?.priority}</p>
              <p className="mt-1 text-sm text-slate-900">{p.recommendation?.action}</p>
              {p.recommendation?.sop && <p className="mt-1 text-[11px] text-slate-500">Procedure: {p.recommendation.sop}</p>}
            </div>
          </Card>
        </Item>
        <Item>
          <Card className="h-full">
            <CardHeader title="Why?" subtitle="Feature contributions to the risk (SHAP-style)" icon={HelpCircle} />
            <div className="p-5"><WhyBars reasons={p.top_reasons ?? []} /></div>
            <div className="px-5 pb-4">
              <button
                onClick={() => openCopilot({ question: `Why is ${p.asset_id} at ${Math.round(p.failure_prob * 100)}% failure risk and what maintenance should we plan?`, assetId: p.asset_id })}
                className="btn btn-accent btn-sm"
              >
                <Bot size={13} /> Ask Copilot
              </button>
            </div>
          </Card>
        </Item>
      </div>

      <Item className="mt-4">
        <Card>
          <CardHeader title="Maintenance schedule" subtitle="Next 7 days · suggested windows from the risk model" icon={CalendarClock} />
          <div className="mt-3"><Schedule predictions={predictions} onPick={setPicked} /></div>
        </Card>
      </Item>

      {metrics?.maintenance && <Item className="mt-4"><ModelCard m={metrics} /></Item>}
    </Stagger>
  )
}
