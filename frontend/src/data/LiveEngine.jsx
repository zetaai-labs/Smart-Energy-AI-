import { useEffect } from 'react'
import { API_URL, getJSON, USE_MOCKS } from '../lib/api'
import { useLive } from '../store/live'
import { applyFault, simulateReading } from './simulator'

const TICK_MS = 1000 // simulator: one reading per second (plan: charts move every second)
const HEALTH_MS = 10_000

function wsUrl() {
  const explicit = import.meta.env.VITE_WS_URL
  if (explicit) return explicit.replace(/\/$/, '') + '/ws/live'
  if (API_URL) return API_URL.replace(/^http/, 'ws') + '/ws/live'
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/live`
}

function withFaults(readings) {
  const { faults, assets } = useLive.getState()
  if (!Object.keys(faults).length) return readings
  return readings.map((r) => {
    const fault = faults[r.asset_id]
    if (!fault) return r
    return applyFault(r, assets.find((a) => a.id === r.asset_id) ?? {}, fault, r.ts)
  })
}

// Pipeline in/out values are not in the /ws/live message yet: derive them so the
// Pipeline page works on backend data too.
function fillPipeline(r, asset) {
  if (asset?.asset_type !== 'pipeline' || r.inlet_flow != null || r.flow_rate == null) return r
  return { ...r, inlet_flow: r.flow_rate, outlet_flow: r.flow_rate * 0.997, inlet_pressure: r.pressure * 1.018, outlet_pressure: r.pressure * 0.982 }
}

// Health check: is the backend reachable?
function useHealth() {
  useEffect(() => {
    if (USE_MOCKS) {
      useLive.getState().setBackendOnline(false)
      return
    }
    let stop = false
    const check = async () => {
      try {
        await getJSON('/health')
        if (!stop) useLive.getState().setBackendOnline(true)
      } catch {
        if (!stop) useLive.getState().setBackendOnline(false)
      }
    }
    check()
    const id = setInterval(check, HEALTH_MS)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [])
}

function useSimulator(active) {
  useEffect(() => {
    if (!active) return
    const tick = (t) => {
      const { assets, latest } = useLive.getState()
      useLive.getState().pushReadings(withFaults(assets.map((a) => simulateReading(a, t, latest[a.id]))))
    }
    // pre-fill two minutes so charts are not empty on first paint
    const now = Date.now()
    for (let i = 120; i > 0; i--) tick(now - i * TICK_MS)
    const id = setInterval(() => tick(Date.now()), TICK_MS)
    return () => clearInterval(id)
  }, [active])
}

function useBackendStream(active) {
  useEffect(() => {
    if (!active) return
    let ws
    let retry
    let closed = false
    getJSON('/api/assets').then((list) => useLive.getState().setAssets(list)).catch(() => {})

    const connect = () => {
      ws = new WebSocket(wsUrl())
      ws.onopen = () => useLive.getState().setWsConnected(true)
      ws.onmessage = (event) => {
        let msg
        try {
          msg = JSON.parse(event.data)
        } catch {
          return
        }
        if (msg.type !== 'sensor_update' || !Array.isArray(msg.data)) return
        const now = Date.now()
        const { assets } = useLive.getState()
        const readings = msg.data.map((d) => fillPipeline({ ...d, measured_at: d.timestamp, ts: now }, assets.find((a) => a.id === d.asset_id)))
        useLive.getState().pushReadings(withFaults(readings))
      }
      ws.onclose = () => {
        useLive.getState().setWsConnected(false)
        if (!closed) retry = setTimeout(connect, 3000)
      }
      ws.onerror = () => ws.close()
    }
    connect()
    return () => {
      closed = true
      clearTimeout(retry)
      ws?.close()
      useLive.getState().setWsConnected(false)
    }
  }, [active])
}

// Mounted once in the app layout. Picks the data source and keeps the live store fed.
export default function LiveEngine() {
  useHealth()
  const preference = useLive((s) => s.preference)
  const backendOnline = useLive((s) => s.backendOnline)
  const source = useLive((s) => s.source)

  useEffect(() => {
    const set = useLive.getState().setSource
    if (USE_MOCKS || preference === 'simulator') set('simulator')
    else if (preference === 'backend') set('backend')
    else if (backendOnline === true) set('backend')
    else if (backendOnline === false) set('simulator')
  }, [preference, backendOnline])

  useSimulator(source === 'simulator')
  useBackendStream(source === 'backend')
  return null
}
