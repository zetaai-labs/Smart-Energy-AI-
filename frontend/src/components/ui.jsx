import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'
import { statusColor, STATUS_LABEL } from '../lib/severity'

export function Card({ className = '', children, glow, ...props }) {
  return (
    <div
      className={`glass rounded-2xl ${className}`}
      style={glow ? { boxShadow: `0 0 0 1px ${glow}55, 0 0 32px ${glow}33` } : undefined}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, icon: Icon, right }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-4">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          {Icon && <Icon size={15} className="text-cyan" />}
          {title}
        </h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

// Staggered fade-up for page sections (50 ms stagger, 300 ms ease-out)
export function Stagger({ children, className = '' }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
    >
      {children}
    </motion.div>
  )
}

export function Item({ children, className = '', ...props }) {
  return (
    <motion.div
      className={className}
      variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } } }}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-white md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-400">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function StatusDot({ status = 'ok', pulse = false, size = 8 }) {
  const color = statusColor(status)
  return (
    <span
      className={`inline-block shrink-0 rounded-full ${pulse ? 'pulse-dot' : ''}`}
      style={{ width: size, height: size, background: color, boxShadow: `0 0 8px ${color}`, '--dot': `${color}99` }}
    />
  )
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
    return <span className="rounded bg-[#10B981]/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#6EE7B7]">Live API</span>
  }
  return (
    <span title="This backend endpoint is not available yet: values are derived in the browser from live readings" className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
      Sample data
    </span>
  )
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton rounded-xl ${className}`} />
}

export function EmptyState({ icon: Icon = Inbox, title, children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <Icon size={28} className="text-slate-600" />
      <p className="text-sm font-medium text-slate-300">{title}</p>
      {children && <p className="max-w-sm text-xs text-slate-500">{children}</p>}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <AlertTriangle size={26} className="text-[#F59E0B]" />
      <p className="text-sm font-medium text-slate-200">{title}</p>
      {message && <p className="max-w-sm text-xs text-slate-500">{message}</p>}
      {onRetry && (
        <button onClick={onRetry} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5">
          <RefreshCw size={12} /> Retry
        </button>
      )}
    </div>
  )
}

// Number that counts up to its value (and eases between updates)
export function CountUp({ value, digits = 0, duration = 700, format }) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    if (value == null || Number.isNaN(value)) return
    const start = performance.now()
    const a = from.current
    let raf
    const step = (now) => {
      const k = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - k) ** 3
      const v = a + (value - a) * eased
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(step)
      else from.current = value
    }
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      from.current = a + (value - a) * Math.min(1, (performance.now() - start) / duration)
    }
  }, [value, duration])
  if (value == null || Number.isNaN(value)) return <span>—</span>
  return <span className="tabular">{format ? format(shown) : shown.toLocaleString('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits })}</span>
}

// Circular progress ring (health score, RUL countdown)
export function Ring({ value, max = 100, size = 120, stroke = 10, color = '#22D3EE', children, track = 'rgba(255,255,255,0.07)' }) {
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
          style={{ transition: 'stroke-dashoffset 600ms ease-out, stroke 300ms', filter: `drop-shadow(0 0 6px ${color}88)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

// Tiny SVG line for tiles and asset cards
export function Sparkline({ values, color = '#22D3EE', width = 120, height = 32, fill = true }) {
  const clean = values.filter((v) => v != null)
  if (clean.length < 2) return <svg width={width} height={height} />
  const min = Math.min(...clean)
  const max = Math.max(...clean)
  const span = max - min || Math.abs(max) * 0.01 || 1
  const step = width / (clean.length - 1)
  const pts = clean.map((v, i) => [i * step, height - 3 - ((v - min) / span) * (height - 6)])
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('')
  const id = `sg${color.replace('#', '')}`
  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={`${d}L${width},${height}L0,${height}Z`} fill={`url(#${id})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

export function Segmented({ options, value, onChange, size = 'sm' }) {
  return (
    <div className="flex rounded-lg bg-black/30 p-0.5">
      {options.map((o) => {
        const id = typeof o === 'string' ? o : o.id
        const label = typeof o === 'string' ? o : o.label
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            className={`rounded-md ${size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'} transition ${value === id ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'}`}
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
      className={`rounded-lg border border-white/10 bg-[#0B1120] px-3 py-1.5 text-sm text-slate-200 outline-none focus:border-cyan/60 ${className}`}
    >
      {children}
    </select>
  )
}
