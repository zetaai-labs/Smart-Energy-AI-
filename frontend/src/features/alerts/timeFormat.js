import { parseTime } from '../../lib/api'

export function timeAgo(value) {
  const date = parseTime(value)
  if (!date) return '–'
  const s = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export function clock(value) {
  const date = parseTime(value)
  return date ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '–'
}

export function dayLabel(value) {
  const date = parseTime(value)
  if (!date) return 'Unknown'
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' })
}
