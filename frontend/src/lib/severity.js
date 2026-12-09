// Severity colours from the design system (plan section 5).
export const SEVERITY = {
  critical: { label: 'Critical', color: '#EF4444', rank: 0 },
  high: { label: 'High', color: '#F97316', rank: 1 },
  medium: { label: 'Medium', color: '#F59E0B', rank: 2 },
  low: { label: 'Low', color: '#38BDF8', rank: 3 },
}

export const OK_COLOR = '#10B981'

export function severityOf(name) {
  return SEVERITY[name] ?? SEVERITY.low
}
