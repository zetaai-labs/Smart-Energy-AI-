import { toast } from 'sonner'
import { pollAlertsNow } from '../features/alerts/useAlerts'
import { postJSON } from '../lib/api'
import { mockResetLocal } from '../mocks/alerts'
import { useLive } from '../store/live'
import { FAULTS } from './simulator'

// Demo Mode: one click starts a fault. When the backend is the data source, the backend
// injects it (alert, database record and email); otherwise it is simulated in the browser.
export async function injectFault(type, assetId) {
  const fault = FAULTS[type]
  const target = assetId || fault.target
  const { source, latest, startFault } = useLive.getState()
  if (source === 'backend') {
    try {
      await postJSON('/api/demo/inject-fault', { asset_id: target, fault_type: fault.backend })
      pollAlertsNow()
      toast.success(`${fault.label} injected on ${target}`, { description: 'Watch the alerts.' })
      return
    } catch (err) {
      toast.error(`Backend injection failed: ${err.message}`, { description: 'Simulating it in the browser instead.' })
    }
  }
  startFault(target, type, type === 'stuck_sensor' ? { stuckValue: latest[target]?.temperature } : {})
  toast(`${fault.label} started on ${target}`, {
    description: source === 'backend' ? 'Simulated in the browser only.' : 'Simulated plant.',
  })
}

export async function resetDemo() {
  const { source, assets, clearFaults } = useLive.getState()
  clearFaults()
  mockResetLocal()
  if (source === 'backend') {
    const results = await Promise.allSettled(assets.map((a) => postJSON(`/api/demo/reset?asset_id=${encodeURIComponent(a.id)}`)))
    const failed = results.filter((r) => r.status === 'rejected').length
    pollAlertsNow()
    if (failed) toast.warning(`Reset: ${failed} asset(s) could not be reset on the backend`)
  }
  toast.success('Demo reset: all assets back to normal')
}
