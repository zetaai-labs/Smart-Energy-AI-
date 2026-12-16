const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const num = new Intl.NumberFormat('en-IN')

export const fmtInr = (v) => (v == null ? '—' : inr.format(v))
export const fmtNum = (v, digits = 0) =>
  v == null || Number.isNaN(v) ? '—' : num.format(Number(v.toFixed(digits)))
export const fmtPct = (v, digits = 0) => (v == null ? '—' : `${(v * 100).toFixed(digits)}%`)

export function fmtHours(h) {
  if (h == null) return '—'
  if (h >= 48) return `${Math.round(h / 24)} d`
  if (h >= 1) return `${Math.round(h)} h`
  return `${Math.round(h * 60)} min`
}

export const clockTime = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
export const shortDateTime = (t) =>
  new Date(t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })
