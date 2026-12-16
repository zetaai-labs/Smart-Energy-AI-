import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'
import { statusColor, STATUS_LABEL } from '../lib/severity'

// `glow` (a colour) now just gives the card a coloured border to draw attention
export function Card({ className = '', children, glow, ...props }) {
  return (
    <div className={`glass rounded-[20px] ${className}`} style={glow ? { borderColor: glow } : undefined} {...props}>
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, icon: Icon, right }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-5">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2.5 text-[15px] font-semibold text-slate-900">
          {Icon && <span className="bubble tint-indigo h-8 w-8"><Icon size={15} /></span>}
          {title}
        </h3>
        {subtitle && <p className={`mt-0.5 text-xs text-slate-500 ${Icon ? 'pl-[42px]' : ''}`}>{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

// Plain layout wrappers (kept so pages need no changes; no animation)
export function Stagger({ children, className = '' }) {
  return <div className={className}>{children}</div>
}

export function Item({ children, className = '', ...props }) {
  return <div className={className} {...props}>{children}</div>
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

// `pulse` is accepted for compatibility but no longer animates
// eslint-disable-next-line no-unused-vars
export function StatusDot({ status = 'ok', pulse = false, size = 8 }) {
  return <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: statusColor(status) }} />
}

export function StatusBadge({ status, label }) {
  const color = statusColor(status)
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ background: `${color}1a`, color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label ?? STATUS_LABEL[status] ?? status}
    </span>
  )
}

// Where the numbers on a card come from: the real API or contract-shaped sample data
export function SourceBadge({ source }) {
  if (source === 'api') {
    return <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Live API</span>
  }
  return (
    <span title="This backend endpoint is not available yet: values are derived in the browser from live readings" className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 ring-1 ring-slate-200">
      Sample data
    </span>
  )
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton rounded-lg ${className}`} />
}

export function EmptyState({ icon: Icon = Inbox, title, children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <Icon size={28} className="text-slate-400" />
      <p className="text-sm font-medium text-slate-700">{title}</p>
      {children && <p className="max-w-sm text-xs text-slate-500">{children}</p>}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <AlertTriangle size={26} className="text-[#F59F00]" />
      <p className="text-sm font-medium text-slate-800">{title}</p>
      {message && <p className="max-w-sm text-xs text-slate-500">{message}</p>}
      {onRetry && (
        <button onClick={onRetry} className="btn btn-secondary btn-sm mt-2">
          <RefreshCw size={12} /> Retry
        </button>
      )}
    </div>
  )
}

// Formatted number (the old count-up animation was removed; `duration` is ignored)
// eslint-disable-next-line no-unused-vars
export function CountUp({ value, digits = 0, duration, format }) {
  if (value == null || Number.isNaN(value)) return <span>—</span>
  return <span className="tabular">{format ? format(value) : value.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits })}</span>
}

// Circular progress ring (health score, RUL countdown)
export function Ring({ value, max = 100, size = 120, stroke = 10, color = '#6366F1', children, track = '#E2E8F0' }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const k = value == null ? 0 : Math.max(0, Math.min(1, value / max))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - k)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

// Tiny SVG line for tiles and asset cards
export function Sparkline({ values, color = '#6366F1', width = 120, height = 32, fill = true }) {
  const clean = values.filter((v) => v != null)
  if (clean.length < 2) return <svg width={width} height={height} />
  const min = Math.min(...clean)
  const max = Math.max(...clean)
  const span = max - min || Math.abs(max) * 0.01 || 1
  const step = width / (clean.length - 1)
  const pts = clean.map((v, i) => [i * step, height - 3 - ((v - min) / span) * (height - 6)])
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('')
  return (
    <svg width={width} height={height} className="overflow-visible">
      {fill && <path d={`${d}L${width},${height}L0,${height}Z`} fill={color} fillOpacity="0.1" />}
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

// Pastel stat card: coloured icon bubble, label, big value, optional sub line and trend chip.
// tint: indigo | mint | peach | sky | rose | amber | violet
export function StatCard({ icon: Icon, tint = 'indigo', label, value, unit, sub, trend, trendGood, right, className = '' }) {
  return (
    <div className={`glass flex flex-col gap-3 rounded-[20px] p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`bubble tint-${tint}`}>{Icon && <Icon size={18} />}</span>
        {trend != null && (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${trendGood == null ? 'bg-slate-100 text-slate-600' : trendGood ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>{trend}</span>
        )}
        {right}
      </div>
      <div>
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-bold text-slate-900 tabular">
          {value ?? '—'}
          {unit && <span className="ml-1 text-sm font-medium text-slate-400">{unit}</span>}
        </p>
        {sub && <p className="mt-0.5 text-[11px] text-slate-500">{sub}</p>}
      </div>
    </div>
  )
}

export function Segmented({ options, value, onChange, size = 'sm' }) {
  return (
    <div className="flex rounded-full bg-white p-1 ring-1 ring-slate-200">
      {options.map((o) => {
        const id = typeof o === 'string' ? o : o.id
        const label = typeof o === 'string' ? o : o.label
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            className={`rounded-full font-semibold ${size === 'sm' ? 'px-3.5 py-1 text-xs' : 'px-4 py-1.5 text-sm'} ${value === id ? 'bg-indigo-500 text-white' : 'text-slate-500 hover:text-slate-900'}`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

export function Select({ value, onChange, children, className = '' }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`field ${className}`}
    >
      {children}
    </select>
  )
}
