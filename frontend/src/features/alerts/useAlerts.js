import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'
import { getJSON, postJSON } from '../../lib/api'
import { usingMocks } from '../../lib/dataMode'
import { getUser } from '../../lib/session'
import { useAlertStore } from '../../store/alerts'
import { useLive } from '../../store/live'
import { localAlerts, mockAlerts, mockUpdateAlert } from '../../mocks/alerts'

const POLL_MS = 3000
let pollNow = null

// Poll right away (e.g. after a browser-simulated fault raised an alert)
export function pollAlertsNow() {
  pollNow?.()
}
const byNewest = (a, b) => new Date(b.created_at) - new Date(a.created_at)

async function fetchAlerts() {
  if (usingMocks()) return mockAlerts().sort(byNewest)
  const remote = await getJSON('/api/alerts')
  return [...localAlerts(), ...remote].sort(byNewest)
}

// One poller for the whole app (every 3 s, inside the 3 s demo target). Calls
// onNewCritical when an open alert appears as critical, or is escalated to critical,
// after the first load.
export function useAlertPoller(onNewCritical) {
  const source = useLive((s) => s.source)
  useEffect(() => {
    if (source === 'connecting') return
    let timer
    let stopped = false
    let seen = null // id -> severity; null until the first load, so old alerts don't ring
    const tick = async () => {
      if (!document.hidden) {
        try {
          const data = await fetchAlerts()
          if (stopped) return
          if (seen) {
            const fresh = data.find((a) => a.severity === 'critical' && a.status === 'open' && seen.get(a.id) !== 'critical')
            if (fresh) onNewCritical?.(fresh)
          }
          seen = new Map(data.map((a) => [a.id, a.severity]))
          useAlertStore.getState().setAlerts(data)
        } catch (err) {
          if (!stopped) useAlertStore.getState().setError(err.message || 'Could not load alerts')
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS)
    }
    pollNow = () => {
      clearTimeout(timer)
      tick()
    }
    tick()
    return () => {
      pollNow = null
      stopped = true
      clearTimeout(timer)
    }
  }, [source, onNewCritical])
}

async function refreshNow() {
  try {
    useAlertStore.getState().setAlerts(await fetchAlerts())
  } catch {
    /* next poll will retry */
  }
}

// Alerts list + ack / resolve actions (reads the shared store).
export function useAlerts() {
  const alerts = useAlertStore((s) => s.alerts)
  const loading = useAlertStore((s) => s.loading)
  const error = useAlertStore((s) => s.error)

  const acknowledge = useCallback(async (id) => {
    const alert = useAlertStore.getState().alerts.find((a) => a.id === id)
    const patch = { status: 'ack', acknowledged_by: getUser() || 'demo_operator', acknowledged_at: new Date().toISOString() }
    useAlertStore.getState().patch(id, patch) // optimistic
    try {
      if (usingMocks() || alert?.local) mockUpdateAlert(id, patch)
      else await postJSON(`/api/alerts/${id}/ack`)
    } catch (err) {
      toast.error(`Alert not acknowledged: ${err.message}`)
    } finally {
      refreshNow()
    }
  }, [])

  const resolve = useCallback(async (id, note) => {
    const alert = useAlertStore.getState().alerts.find((a) => a.id === id)
    const patch = { status: 'resolved', resolved_by: getUser() || 'demo_operator', resolved_at: new Date().toISOString(), resolution_note: note || null }
    useAlertStore.getState().patch(id, patch)
    try {
      if (usingMocks() || alert?.local) mockUpdateAlert(id, patch)
      else await postJSON(`/api/alerts/${id}/resolve`, { resolution_note: note || null })
    } catch (err) {
      toast.error(`Alert not resolved: ${err.message}`)
    } finally {
      refreshNow()
    }
  }, [])

  return { alerts, loading, error, refresh: refreshNow, acknowledge, resolve }
}
