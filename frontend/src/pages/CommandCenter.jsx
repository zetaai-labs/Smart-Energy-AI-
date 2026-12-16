import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, Bell, CalendarClock, Gauge, HeartPulse, IndianRupee, Leaf, PieChart, Sparkles, Timer, Zap } from 'lucide-react'
import EChart from '../components/EChart'
import { Card, CardHeader, EmptyState, PageHeader, Ring, SourceBadge, Sparkline, StatCard, StatusBadge, StatusDot } from '../components/ui'
import { assetById, METRICS, TYPE_LABEL } from '../data/assets'
import { assetStatus, healthScore, plantHealth } from '../data/derive'
import { useKpis, useMaintenance } from '../data/queries'
import { timeAgo } from '../features/alerts/timeFormat'
import { openCopilot } from '../features/copilot/copilotBus'
import { AXIS, GRID, TOOLTIP } from '../lib/chartTheme'
import { fmtHours, fmtInr, fmtNum } from '../lib/format'
import { severityOf, statusColor } from '../lib/severity'
import { useAlertStore } from '../store/alerts'
import { useLive, useUi } from '../store/live'

const KEY_METRIC = { pump: 'vibration', compressor: 'power_kw', heat_exchanger: 'temperature', motor: 'power_kw', pipeline: 'flow_rate' }
const EMPTY = []
const healthColor = (h) => (h == null ? '#8A8FA8' : h >= 85 ? '#12B886' : h >= 65 ? '#F59F00' : '#FA5252')
const QUICK_QUESTIONS = ['Which machine is most likely to fail next?', 'Where is energy being wasted right now?', 'Summarise the active alerts']

function AssetCard({ asset }) {
  const reading = useLive((s) => s.latest[asset.id])
  const history = useLive((s) => s.history[asset.id] ?? EMPTY)
  const openAsset = useUi((s) => s.openAsset)
  const status = assetStatus(asset, reading)
  const health = healthScore(asset, reading)
  const metric = KEY_METRIC[asset.asset_type]
  const color = statusColor(status)
  return (
    <button
      onClick={() => openAsset(asset.id)}
      className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 text-left hover:border-indigo-200 hover:bg-white"
      style={status !== 'ok' ? { borderColor: color, background: `${color}0d` } : undefined}
    >
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-indigo-600 ring-1 ring-slate-200">{asset.id}</span>
        <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: healthColor(health) }}>
          <HeartPulse size={12} /> {health ?? '—'}
        </span>
      </div>
      <p className="mt-2 truncate text-sm font-semibold text-slate-900">{asset.name}</p>
      <p className="flex items-center gap-1.5 text-[11px] text-slate-500"><StatusDot status={status} size={6} /> {TYPE_LABEL[asset.asset_type]}</p>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{METRICS[metric].short}</p>
          <p className="text-sm font-bold text-slate-900 tabular">
            {fmtNum(reading?.[metric], METRICS[metric].digits)} <span className="text-[10px] font-medium text-slate-400">{METRICS[metric].unit}</span>
          </p>
        </div>
        <Sparkline values={history.slice(-40).map((r) => r[metric])} color={status === 'ok' ? '#6366F1' : color} width={90} height={30} />
      </div>
    </button>
  )
}

// Live plant power (sum of all assets) over the last minutes: the "activity" chart
function PowerChart({ assets, history }) {
  const option = useMemo(() => {
    const powered = assets.filter((a) => a.baseline?.power_kw != null)
    const n = Math.min(...powered.map((a) => history[a.id]?.length ?? 0))
    const len = Number.isFinite(n) ? Math.min(n, 120) : 0
    const data = Array.from({ length: len }, (_, i) => {
      const ts = history[powered[0].id][history[powered[0].id].length - len + i]?.ts
      const kw = powered.reduce((s, a) => s + (history[a.id][history[a.id].length - len + i]?.power_kw ?? 0), 0)
      return [ts, Math.round(kw)]
    })
    return {
      grid: { ...GRID, left: 52, top: 16 },
      tooltip: { ...TOOLTIP, valueFormatter: (v) => `${fmtNum(v)} kW` },
      xAxis: { type: 'time', ...AXIS, splitLine: { show: false } },
      yAxis: { type: 'value', scale: true, ...AXIS },
      series: [{
        type: 'line', data, smooth: 0.35, symbol: 'none',
        lineStyle: { width: 3, color: '#6366F1' },
        areaStyle: { color: '#6366F1', opacity: 0.08 },
      }],
    }
  }, [assets, history])
  return <EChart option={option} height={230} />
}

function StatusDonut({ counts }) {
  const total = counts.ok + counts.warn + counts.crit
  const option = useMemo(() => ({
    tooltip: { trigger: 'item', backgroundColor: '#fff', borderColor: '#EEF0F6', textStyle: { color: '#1E2239' } },
    series: [{
      type: 'pie', radius: ['62%', '86%'], center: ['50%', '50%'], avoidLabelOverlap: true, label: { show: false },
      itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 8 },
      data: [
        { name: 'Normal', value: counts.ok, itemStyle: { color: '#20C997' } },
        { name: 'Warning', value: counts.warn, itemStyle: { color: '#FCC419' } },
        { name: 'Critical', value: counts.crit, itemStyle: { color: '#FA5252' } },
      ],
    }],
  }), [counts])
  return (
    <div className="relative">
      <EChart option={option} height={170} />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-slate-900">{total}</span>
        <span className="text-[11px] text-slate-500">assets</span>
      </div>
    </div>
  )
}

function UpcomingMaintenance() {
  const { data } = useMaintenance()
  const openAsset = useUi((s) => s.openAsset)
  const list = [...(data?.predictions ?? [])].sort((a, b) => b.failure_prob - a.failure_prob).slice(0, 4)
  const tint = { critical: 'tint-rose', high: 'tint-peach', medium: 'tint-amber', low: 'tint-mint' }
  return (
    <Card>
      <CardHeader title="Upcoming maintenance" icon={CalendarClock} right={<Link to="/maintenance" className="text-xs font-semibold text-indigo-600 hover:underline">See all</Link>} />
      <div className="space-y-2 p-4">
        {!list.length && <EmptyState title="No predictions yet" />}
        {list.map((p) => (
          <button key={p.asset_id} onClick={() => openAsset(p.asset_id)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-slate-50">
            <span className={`bubble h-10 w-10 text-[11px] font-bold ${tint[p.risk] ?? 'tint-indigo'}`}>{p.asset_id}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-900">{assetById(p.asset_id)?.name ?? p.asset_id}</span>
              <span className="block truncate text-xs text-slate-500">{p.recommendation?.action ?? 'Routine maintenance'}</span>
            </span>
            <span className="text-right">
              <span className="block text-sm font-bold text-slate-900 tabular">{Math.round(p.failure_prob * 100)}%</span>
              <span className="block text-[11px] text-slate-400">{p.rul_capped ? '30 d+' : fmtHours(p.rul_hours)}</span>
            </span>
          </button>
        ))}
      </div>
    </Card>
  )
}

function AlertFeed() {
  const alerts = useAlertStore((s) => s.alerts)
  const navigate = useNavigate()
  const recent = alerts.filter((a) => a.status !== 'resolved').slice(0, 5)
  return (
    <Card>
      <CardHeader title="Live alerts" icon={Bell} right={<Link to="/alerts" className="text-xs font-semibold text-indigo-600 hover:underline">All alerts</Link>} />
      <div className="space-y-1 p-3">
        {!recent.length && <EmptyState title="No active alerts">All assets within normal limits.</EmptyState>}
        {recent.map((a) => {
          const sev = severityOf(a.severity)
          return (
            <button key={a.id} onClick={() => navigate(`/alerts?alert=${a.id}`)} className="flex w-full items-start gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-slate-50">
              <span className="mt-1 h-8 w-1.5 shrink-0 rounded-full" style={{ background: sev.color }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">{a.asset_id} · {a.title}</span>
                <span className="block truncate text-xs text-slate-500">{a.message}</span>
              </span>
              <span className="shrink-0 text-[11px] text-slate-400">{timeAgo(a.created_at)}</span>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

function CopilotCard() {
  return (
    <div className="rounded-[20px] bg-indigo-500 p-5 text-white shadow-[0_18px_40px_-20px_rgba(99,102,241,0.9)]">
      <div className="flex items-center gap-3">
        <span className="bubble h-10 w-10 bg-white/20"><Sparkles size={18} /></span>
        <div>
          <p className="font-semibold">AI Copilot</p>
          <p className="text-xs text-indigo-100">Answers with live numbers and SOP sources</p>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {QUICK_QUESTIONS.map((q) => (
          <button key={q} onClick={() => openCopilot({ question: q })} className="block w-full rounded-xl bg-white/15 px-3 py-2 text-left text-xs font-medium hover:bg-white/25">
            {q}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function CommandCenter() {
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const history = useLive((s) => s.history)
  const alerts = useAlertStore((s) => s.alerts)
  const { data: kpis, source } = useKpis()
  const health = plantHealth(assets, latest)
  const statuses = assets.map((a) => assetStatus(a, latest[a.id]))
  const counts = {
    ok: statuses.filter((s) => s === 'ok' || s === 'low').length,
    warn: statuses.filter((s) => s === 'medium' || s === 'high').length,
    crit: statuses.filter((s) => s === 'critical').length,
  }
  const activeAlerts = alerts.filter((a) => a.status !== 'resolved').length
  const criticalOpen = alerts.filter((a) => a.status === 'open' && a.severity === 'critical').length
  const powerSpark = useMemo(() => {
    const powered = assets.filter((a) => a.baseline?.power_kw != null)
    const n = Math.min(...powered.map((a) => history[a.id]?.length ?? 0), 40)
    if (!Number.isFinite(n) || n < 2) return []
    return Array.from({ length: n }, (_, i) => powered.reduce((s, a) => s + (history[a.id][history[a.id].length - n + i]?.power_kw ?? 0), 0))
  }, [assets, history])

  return (
    <div>
      <PageHeader title="Command Center" subtitle="Whole plant at a glance: health, energy, cost and the alerts that need you now.">
        <SourceBadge source={source} />
      </PageHeader>

      <div className="grid gap-5 xl:grid-cols-[1fr_330px]">
        {/* main column */}
        <div className="min-w-0 space-y-5">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard icon={Bell} tint={criticalOpen ? 'rose' : 'amber'} label="Active alerts" value={activeAlerts}
              sub={criticalOpen ? `${criticalOpen} critical open` : 'none critical'} trend={criticalOpen ? 'Action' : 'OK'} trendGood={!criticalOpen} />
            <StatCard icon={Zap} tint="indigo" label="Power now" value={fmtNum(kpis.power_kw)} unit="kW" sub="all assets, live"
              right={<Sparkline values={powerSpark} color="#6366F1" width={70} height={26} fill={false} />} />
            <StatCard icon={IndianRupee} tint="peach" label="Energy cost / day" value={fmtInr(kpis.cost_inr_per_day)} sub="at ₹8.5 per kWh" />
            <StatCard icon={HeartPulse} tint="mint" label="Plant uptime" value={fmtNum(kpis.uptime_pct, 1)} unit="%" sub="last 30 days" />
          </div>

          <Card>
            <CardHeader title="Plant power" subtitle="Total load of all assets, live (last 2 minutes)" icon={Activity}
              right={<span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-600">{fmtNum(kpis.power_kw)} kW now</span>} />
            <div className="px-3 pb-2"><PowerChart assets={assets} history={history} /></div>
          </Card>

          <Card>
            <CardHeader title="Assets" subtitle="Click an asset for live details" icon={Gauge}
              right={<div className="flex flex-wrap justify-end gap-1.5">{assets.filter((a, i) => statuses[i] !== 'ok').map((a) => (
                <StatusBadge key={a.id} status={assetStatus(a, latest[a.id])} label={`${a.id} needs attention`} />
              ))}</div>} />
            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {assets.map((a) => <AssetCard key={a.id} asset={a} />)}
            </div>
          </Card>
        </div>

        {/* right column */}
        <div className="grid content-start gap-5 md:grid-cols-2 xl:grid-cols-1">
          <Card className="flex flex-col items-center p-5" glow={criticalOpen ? '#FA5252' : undefined}>
            <p className="self-start text-[15px] font-semibold text-slate-900">Plant health</p>
            <div className="my-3">
              <Ring value={health} size={150} stroke={14} color={healthColor(health)} track="#EEF0F6">
                <span className="text-4xl font-bold text-slate-900 tabular">{health ?? '—'}</span>
                <span className="text-xs text-slate-500">of 100</span>
              </Ring>
            </div>
            <div className="grid w-full grid-cols-2 gap-2">
              <div className="rounded-2xl tint-sky p-3">
                <p className="flex items-center gap-1 text-[11px] font-semibold"><Leaf size={12} /> Intensity</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 tabular">{fmtNum(kpis.energy_intensity_kwh_per_m3, 3)} <span className="text-[10px] font-medium text-slate-500">kWh/m³</span></p>
              </div>
              <div className="rounded-2xl tint-violet p-3">
                <p className="flex items-center gap-1 text-[11px] font-semibold"><Timer size={12} /> MTBF / MTTR</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 tabular">{fmtNum(kpis.mtbf_hours)} / {fmtNum(kpis.mttr_hours, 1)} <span className="text-[10px] font-medium text-slate-500">h</span></p>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Plant status" icon={PieChart} />
            <div className="px-5 pb-5">
              <StatusDonut counts={counts} />
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                {[['Normal', counts.ok, '#20C997'], ['Warning', counts.warn, '#FCC419'], ['Critical', counts.crit, '#FA5252']].map(([l, v, c]) => (
                  <div key={l} className="rounded-2xl bg-slate-50 py-2">
                    <p className="text-lg font-bold text-slate-900">{v}</p>
                    <p className="flex items-center justify-center gap-1 text-[11px] text-slate-500"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</p>
                  </div>
                ))}
              </div>
            </div>
          </Card>
          <CopilotCard />
          <UpcomingMaintenance />
          <AlertFeed />
        </div>
      </div>
    </div>
  )
}
