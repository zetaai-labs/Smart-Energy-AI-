import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, Bell, Gauge, HeartPulse, IndianRupee, Leaf, Zap } from 'lucide-react'
import { Card, CardHeader, CountUp, EmptyState, Item, PageHeader, Ring, SourceBadge, Sparkline, Stagger, StatusBadge, StatusDot } from '../components/ui'
import { METRICS, TYPE_LABEL } from '../data/assets'
import { assetStatus, healthScore, plantHealth } from '../data/derive'
import { useKpis } from '../data/queries'
import { timeAgo } from '../features/alerts/timeFormat'
import { fmtNum } from '../lib/format'
import { severityOf, statusColor } from '../lib/severity'
import { useAlertStore } from '../store/alerts'
import { useLive, useUi } from '../store/live'

const KEY_METRIC = { pump: 'vibration', compressor: 'power_kw', heat_exchanger: 'temperature', motor: 'power_kw', pipeline: 'flow_rate' }
const EMPTY = []

function KpiTile({ icon: Icon, label, value, digits = 0, unit, prefix, trend, color = '#22D3EE', spark }) {
  return (
    <Card className="relative overflow-hidden p-4">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Icon size={14} style={{ color }} />
        {label}
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold text-white md:text-3xl">
        {prefix}
        <CountUp value={value} digits={digits} />
        {unit && <span className="ml-1 text-sm font-normal text-slate-500">{unit}</span>}
      </p>
      {trend && <p className="mt-0.5 text-[11px] text-slate-500">{trend}</p>}
      {spark && <div className="absolute bottom-0 right-0 opacity-70"><Sparkline values={spark} color={color} width={110} height={36} /></div>}
    </Card>
  )
}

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
      className="glass group rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:bg-white/[0.07]"
      style={status !== 'ok' ? { boxShadow: `0 0 0 1px ${color}66, 0 0 24px ${color}33` } : undefined}
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2">
          <StatusDot status={status} pulse />
          <span className="font-mono text-xs text-cyan">{asset.id}</span>
        </span>
        <span className="font-mono text-sm" style={{ color: health >= 85 ? '#10B981' : health >= 65 ? '#F59E0B' : '#EF4444' }}>{health ?? '—'}</span>
      </div>
      <p className="mt-1 truncate text-sm font-medium text-white">{asset.name}</p>
      <p className="text-[11px] text-slate-500">{TYPE_LABEL[asset.asset_type]}</p>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-slate-500">{METRICS[metric].short}</p>
          <p className="font-mono text-sm text-slate-100">
            {fmtNum(reading?.[metric], METRICS[metric].digits)} <span className="text-[10px] text-slate-500">{METRICS[metric].unit}</span>
          </p>
        </div>
        <Sparkline values={history.slice(-40).map((r) => r[metric])} color={color} width={96} height={30} />
      </div>
    </button>
  )
}

function AlertFeed() {
  const alerts = useAlertStore((s) => s.alerts)
  const navigate = useNavigate()
  const recent = alerts.filter((a) => a.status !== 'resolved').slice(0, 7)
  return (
    <Card className="flex flex-col">
      <CardHeader title="Live alert feed" icon={Bell} right={<Link to="/alerts" className="text-xs text-cyan hover:underline">All alerts</Link>} />
      <div className="flex-1 space-y-1.5 p-3">
        {!recent.length && <EmptyState title="No active alerts">All assets within normal limits.</EmptyState>}
        {recent.map((a) => {
          const sev = severityOf(a.severity)
          return (
            <button
              key={a.id}
              onClick={() => navigate(`/alerts?alert=${a.id}`)}
              className="flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-white/[0.04]"
            >
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.severity === 'critical' && a.status === 'open' ? 'blink' : ''}`} style={{ background: sev.color, boxShadow: `0 0 8px ${sev.color}` }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-slate-100">
                  <span className="font-mono text-xs text-slate-400">{a.asset_id}</span> · {a.title}
                </p>
                <p className="truncate text-xs text-slate-500">{a.message}</p>
              </div>
              <span className="shrink-0 text-[11px] text-slate-500">{timeAgo(a.created_at)}</span>
            </button>
          )
        })}
      </div>
    </Card>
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
  const counts = { ok: statuses.filter((s) => s === 'ok').length, warn: statuses.filter((s) => s === 'medium' || s === 'high').length, crit: statuses.filter((s) => s === 'critical').length }
  const activeAlerts = alerts.filter((a) => a.status !== 'resolved').length
  const criticalOpen = alerts.filter((a) => a.status === 'open' && a.severity === 'critical').length

  const powerSeries = useMemo(() => {
    const powered = assets.filter((a) => a.baseline?.power_kw != null)
    const n = Math.min(...powered.map((a) => history[a.id]?.length ?? 0))
    if (!Number.isFinite(n) || n < 2) return []
    return Array.from({ length: Math.min(n, 60) }, (_, i) =>
      powered.reduce((s, a) => s + (history[a.id][history[a.id].length - Math.min(n, 60) + i]?.power_kw ?? 0), 0),
    )
  }, [assets, history])

  const ringColor = health == null ? '#64748B' : health >= 85 ? '#10B981' : health >= 65 ? '#F59E0B' : '#EF4444'

  return (
    <Stagger>
      <Item>
        <PageHeader title="Command Center" subtitle="Whole plant at a glance: health, energy, cost and the alerts that need you now.">
          <SourceBadge source={source} />
        </PageHeader>
      </Item>

      <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <Item>
          <Card className="flex h-full flex-col items-center justify-center gap-4 p-6" glow={criticalOpen ? '#EF4444' : undefined}>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Plant health score</p>
            <Ring value={health} size={190} stroke={14} color={ringColor}>
              <span className="font-mono text-5xl font-semibold text-white"><CountUp value={health} /></span>
              <span className="text-xs text-slate-500">of 100</span>
            </Ring>
            <div className="flex gap-4 text-xs">
              <span className="flex items-center gap-1.5"><StatusDot status="ok" /> {counts.ok} normal</span>
              <span className="flex items-center gap-1.5"><StatusDot status="medium" /> {counts.warn} warning</span>
              <span className="flex items-center gap-1.5"><StatusDot status="critical" /> {counts.crit} critical</span>
            </div>
          </Card>
        </Item>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <Item><KpiTile icon={Bell} label="Active alerts" value={activeAlerts} color={criticalOpen ? '#EF4444' : '#F59E0B'} trend={criticalOpen ? `${criticalOpen} critical open` : 'none critical'} /></Item>
          <Item><KpiTile icon={Zap} label="Power now" value={kpis.power_kw} unit="kW" spark={powerSeries} trend="all assets, live" /></Item>
          <Item><KpiTile icon={IndianRupee} label="Energy cost / day" value={kpis.cost_inr_per_day} prefix="₹" color="#3B82F6" trend="at ₹8.5 / kWh" /></Item>
          <Item><KpiTile icon={HeartPulse} label="Plant uptime" value={kpis.uptime_pct} digits={1} unit="%" color="#10B981" trend="last 30 days" /></Item>
          <Item><KpiTile icon={Leaf} label="Energy intensity" value={kpis.energy_intensity_kwh_per_m3} digits={3} unit="kWh/m³" color="#10B981" trend="per m³ moved" /></Item>
          <Item><KpiTile icon={Gauge} label="MTBF / MTTR" value={kpis.mtbf_hours} unit={`h / ${kpis.mttr_hours ?? '—'} h`} color="#38BDF8" trend="mean time between failures / to repair" /></Item>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_400px]">
        <Item>
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between px-1">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white"><Activity size={15} className="text-cyan" /> Assets</h3>
              <span className="text-xs text-slate-500">Click an asset for details</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
              {assets.map((a) => <AssetCard key={a.id} asset={a} />)}
            </div>
          </Card>
        </Item>
        <Item><AlertFeed /></Item>
      </div>

      <Item className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">
        {assets.filter((a, i) => statuses[i] !== 'ok').map((a) => (
          <StatusBadge key={a.id} status={assetStatus(a, latest[a.id])} label={`${a.id} needs attention`} />
        ))}
      </Item>
    </Stagger>
  )
}
