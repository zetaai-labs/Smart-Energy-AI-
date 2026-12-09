import { USE_MOCKS } from './api'
import { useLive } from '../store/live'
import { useAlertStore } from '../store/alerts'
import { METRIC_KEYS } from '../data/assets'

// True when plant data comes from src/mocks / the browser simulator instead of the
// backend: VITE_USE_MOCKS=true, "Simulator" picked in Demo Mode, or backend offline.
export function usingMocks() {
  if (USE_MOCKS) return true
  return useLive.getState().source === 'simulator'
}

export function useUsingMocks() {
  const source = useLive((s) => s.source)
  return USE_MOCKS || source === 'simulator'
}

// The Copilot (Gemini + SOPs) stays real whenever the backend is reachable, even when
// the plant data on screen is simulated; then it is sent that data as `live_context`.
export function copilotUsesMocks() {
  if (USE_MOCKS) return true
  return useLive.getState().backendOnline !== true
}

const round = (v) => (typeof v === 'number' ? +v.toFixed(2) : v)

function readingFor(r) {
  const out = { asset_id: r.asset_id }
  for (const k of [...METRIC_KEYS, 'inlet_flow', 'outlet_flow', 'inlet_pressure', 'outlet_pressure', 'fault_label']) {
    if (r[k] != null) out[k] = round(r[k])
  }
  return out
}

export function readingsOf(assetId) {
  const r = useLive.getState().latest[assetId]
  return r ? readingFor(r) : null
}

// What the dashboard shows that the backend database does not know about, or null.
export function liveContext(assetId) {
  const { source, faults, latest } = useLive.getState()
  const simulated = source === 'simulator'
  const faulted = Object.keys(faults)
  if (!simulated && !faulted.length) return null
  const ids = simulated ? Object.keys(latest) : faulted
  const focus = assetId && ids.includes(assetId) ? [assetId, ...ids.filter((i) => i !== assetId)] : ids
  const alerts = useAlertStore.getState().alerts
    .filter((a) => a.status !== 'resolved' && (simulated || a.local))
    .slice(0, 10)
    .map((a) => ({ asset_id: a.asset_id, severity: a.severity, title: a.title, alert_type: a.alert_type, message: a.message, created_at: a.created_at }))
  return {
    source: simulated ? 'simulator' : 'demo_fault',
    readings: focus.slice(0, 12).map((id) => latest[id]).filter(Boolean).map(readingFor),
    alerts,
  }
}
