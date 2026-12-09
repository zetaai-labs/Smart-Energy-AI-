// Severity colours from the design system (plan section 5).
export const SEVERITY = {
  critical: { label: 'Critical', color: '#DC2626', rank: 0 },
  high: { label: 'High', color: '#EA580C', rank: 1 },
  medium: { label: 'Medium', color: '#D97706', rank: 2 },
  low: { label: 'Low', color: '#0284C7', rank: 3 },
}

export const OK_COLOR = '#059669'

export function severityOf(name) {
  return SEVERITY[name] ?? SEVERITY.low
}

// Asset / segment status colours (status = 'ok' or a severity name)
export const STATUS_COLOR = {
  ok: OK_COLOR,
  normal: OK_COLOR,
  low: SEVERITY.low.color,
  medium: SEVERITY.medium.color,
  warning: SEVERITY.medium.color,
  high: SEVERITY.high.color,
  critical: SEVERITY.critical.color,
  leak: SEVERITY.critical.color,
  blockage: SEVERITY.high.color,
  unknown: '#64748B',
}

export const STATUS_LABEL = {
  ok: 'Normal', normal: 'Normal', low: 'Low', medium: 'Warning', warning: 'Warning', high: 'High',
  critical: 'Critical', leak: 'Leak', blockage: 'Blockage', unknown: 'No data',
}

export const statusColor = (s) => STATUS_COLOR[s] ?? STATUS_COLOR.unknown
