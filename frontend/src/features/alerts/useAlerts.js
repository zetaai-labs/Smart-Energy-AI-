import { useCallback, useEffect, useRef, useState } from 'react'
import { getJSON, postJSON, USE_MOCKS } from '../../lib/api'
import { mockAlerts, mockUpdateAlert } from '../../mocks/alerts'

const POLL_MS = 3000

// Alerts list with polling (every 3 s, so an injected fault shows up within the 3 s
// demo target) and ack / resolve actions. When /ws/live starts sending
// {type: "alert"} events (Day 8), call `refresh()` on them for instant updates.
export function useAlerts({ onNewCritical } = {}) {
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const seenIds = useRef(null) // null until the first load, so old alerts don't ring
  const onNewCriticalRef = useRef(onNewCritical)

  useEffect(() => {
    onNewCriticalRef.current = onNewCritical
  }, [onNewCritical])

  const refresh = useCallback(async () => {
    try {
      const data = USE_MOCKS ? mockAlerts() : await getJSON('/api/alerts')
      if (seenIds.current) {
        const fresh = data.filter((a) => !seenIds.current.has(a.id) && a.severity === 'critical' && a.status === 'open')
        if (fresh.length) onNewCriticalRef.current?.(fresh[0])
      }
      seenIds.current = new Set(data.map((a) => a.id))
      setAlerts(data)
      setError(null)
    } catch (err) {
      setError(err.message || 'Could not load alerts')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let timer
    const tick = async () => {
      if (!document.hidden) await refresh()
      timer = setTimeout(tick, POLL_MS)
    }
    tick()
    return () => clearTimeout(timer)
  }, [refresh])

  const patchLocal = (id, patch) => setAlerts((list) => list.map((a) => (a.id === id ? { ...a, ...patch } : a)))

  const acknowledge = useCallback(
    async (id) => {
      const patch = { status: 'ack', acknowledged_by: 'demo_operator', acknowledged_at: new Date().toISOString() }
      patchLocal(id, patch) // optimistic
      try {
        if (USE_MOCKS) mockUpdateAlert(id, patch)
        else await postJSON(`/api/alerts/${id}/ack`)
      } finally {
        refresh()
      }
    },
    [refresh],
  )

  const resolve = useCallback(
    async (id, note) => {
      const patch = { status: 'resolved', resolved_by: 'demo_operator', resolved_at: new Date().toISOString(), resolution_note: note || null }
      patchLocal(id, patch)
      try {
        if (USE_MOCKS) mockUpdateAlert(id, patch)
        else await postJSON(`/api/alerts/${id}/resolve`, { resolution_note: note || null })
      } finally {
        refresh()
      }
    },
    [refresh],
  )

  return { alerts, loading, error, refresh, acknowledge, resolve }
}
