import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'
import { statusColor, STATUS_LABEL } from '../lib/severity'

// `glow` (a colour) now just gives the card a coloured border to draw attention
export function Card({ className = '', children, glow, ...props }) {
  return (
    <div className={`glass rounded-xl ${className}`} style={glow ? { borderColor: glow } : undefined} {...props}>
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, icon: Icon, right }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-4">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          {Icon && <Icon size={15} className="text-blue-600" />}
          {title}
        </h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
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
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-600">{subtitle}</p>}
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
    <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium" style={{ background: `${color}1f`, color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label ?? STATUS_LABEL[status] ?? status}
    </span>
  )
}

// Where the numbers on a card come from: the real API or contract-shaped sample data
export function SourceBadge({ source }) {
  if (source === 'api') {
    return <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-emerald-700">Live API</span>
  }
  return (
    <span title="This backend endpoint is not available yet: values are derived in the browser from live readings" className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-600">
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
      <AlertTriangle size={26} className="text-[#D97706]" />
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
export function Ring({ value, max = 100, size = 120, stroke = 10, color = '#2563EB', children, track = '#E2E8F0' }) {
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
export function Sparkline({ values, color = '#2563EB', width = 120, height = 32, fill = true }) {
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
      {fill && <path d={`${d}L${width},${height}L0,${height}Z`} fill={color} fillOpacity="0.08" />}
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

export function Segmented({ options, value, onChange, size = 'sm' }) {
  return (
    <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
      {options.map((o) => {
        const id = typeof o === 'string' ? o : o.id
        const label = typeof o === 'string' ? o : o.label
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            className={`rounded-md font-medium ${size === 'sm' ? 'px-3 py-1 text-xs' : 'px-3.5 py-1.5 text-sm'} ${value === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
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
