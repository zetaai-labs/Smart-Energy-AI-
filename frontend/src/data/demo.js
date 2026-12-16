import { toast } from 'sonner'
import { postJSON } from '../lib/api'
import { mockResetLocal } from '../mocks/alerts'
import { useLive } from '../store/live'
import { FAULTS } from './simulator'

// Demo Mode: one click starts a fault. When the backend is the data source and it has a
// matching fault type, the backend injects it (its alert engine reacts); otherwise the
// fault is simulated in the browser on top of the live readings.
export async function injectFault(type, assetId) {
  const fault = FAULTS[type]
  const target = assetId || fault.target
  const { source, latest, startFault } = useLive.getState()
  if (source === 'backend' && fault.backend) {
    try {
      await postJSON('/api/demo/inject-fault', { asset_id: target, fault_type: fault.backend })
      toast.success(`${fault.label} injected on ${target}`, { description: 'Backend fault injection. Watch the alerts.' })
      return
    } catch (err) {
      toast.error(`Backend injection failed: ${err.message}`, { description: 'Simulating it in the browser instead.' })
    }
  }
  startFault(target, type, type === 'stuck_sensor' ? { stuckValue: latest[target]?.temperature } : {})
  toast(`${fault.label} started on ${target}`, {
    description: source === 'backend' ? 'Simulated in the browser (no backend fault type for this yet).' : 'Simulated plant.',
  })
}

export async function resetDemo() {
  const { source, assets, clearFaults } = useLive.getState()
  clearFaults()
  mockResetLocal()
  if (source === 'backend') {
    const results = await Promise.allSettled(assets.map((a) => postJSON(`/api/demo/reset?asset_id=${encodeURIComponent(a.id)}`)))
    const failed = results.filter((r) => r.status === 'rejected').length
    if (failed) toast.warning(`Reset: ${failed} asset(s) could not be reset on the backend`)
  }
  toast.success('Demo reset: all assets back to normal')
}
