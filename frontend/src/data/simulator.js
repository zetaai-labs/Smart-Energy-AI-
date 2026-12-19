// Client-side plant simulator. Used when the backend is offline or the user picks
// "Simulator" in Demo Mode, and to overlay a Demo Mode fault if the backend could not inject it.

export const FAULTS = {
  leak: { label: 'Pipeline leak', target: 'PL-3', backend: 'pipeline_leak', hint: 'Outlet flow drops ~12 %, pressure falls' },
  blockage: { label: 'Blockage', target: 'PL-1', backend: 'high_pressure', hint: 'Pressure up, flow down' },
  overheating: { label: 'Overheating', target: 'H-301', backend: 'high_temperature', hint: 'Temperature climbs fast' },
  bearing_wear: { label: 'Bearing wear', target: 'P-101', backend: 'high_vibration', hint: 'Vibration rises, temp follows' },
  stuck_sensor: { label: 'Stuck sensor', target: 'C-201', backend: 'stuck_sensor', hint: 'Temperature reading freezes' },
  energy_spike: { label: 'Energy spike', target: 'M-401', backend: 'energy_spike', hint: 'Power +25 % with no flow change' },
}

const gauss = () => {
  let u = 0
  let v = 0
  while (!u) u = Math.random()
  while (!v) v = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

const NOISE = { temperature: 0.006, pressure: 0.008, flow_rate: 0.01, vibration: 0.05, power_kw: 0.012 }

// Smooth plant-wide load cycle so lines move like a real process
function loadFactor(t) {
  return 1 + 0.025 * Math.sin(t / 90_000) + 0.012 * Math.sin(t / 23_000)
}

export function simulateReading(asset, t, prev) {
  const b = asset.baseline ?? {}
  const load = loadFactor(t + asset.id.charCodeAt(asset.id.length - 1) * 7000)
  const r = { asset_id: asset.id, asset_name: asset.name, ts: t, fault_label: null }
  for (const key of Object.keys(NOISE)) {
    const base = b[key]
    if (base == null) {
      r[key] = null
      continue
    }
    const scale = key === 'vibration' || key === 'temperature' ? 1 : load
    const target = base * scale * (1 + NOISE[key] * gauss())
    // light smoothing against the previous value
    r[key] = prev?.[key] != null ? prev[key] * 0.35 + target * 0.65 : target
  }
  if (asset.asset_type === 'pipeline') {
    r.inlet_flow = r.flow_rate
    r.outlet_flow = r.flow_rate * (0.997 + 0.001 * gauss())
    r.inlet_pressure = r.pressure * 1.018
    r.outlet_pressure = r.pressure * 0.982
  }
  return r
}

// Apply a Demo Mode fault on top of a reading. Effects ramp in over ~4 s, so the
// fault -> alert path stays inside the plan's 3 s target after detection.
const RAMP_MS = 4000

export function applyFault(reading, asset, fault, t) {
  if (!fault) return reading
  const k = Math.min(1, Math.max(0, (t - fault.startedAt) / RAMP_MS))
  const r = { ...reading, fault_label: fault.type }
  const b = asset.baseline ?? {}
  switch (fault.type) {
    case 'leak': {
      const inlet = r.inlet_flow ?? r.flow_rate ?? b.flow_rate
      r.inlet_flow = inlet
      r.outlet_flow = inlet * (1 - 0.12 * k)
      r.flow_rate = (r.inlet_flow + r.outlet_flow) / 2
      if (r.pressure != null) r.pressure *= 1 - 0.18 * k
      r.inlet_pressure = (r.inlet_pressure ?? r.pressure) * (1 - 0.05 * k)
      r.outlet_pressure = (r.outlet_pressure ?? r.pressure) * (1 - 0.25 * k)
      break
    }
    case 'blockage':
      if (r.pressure != null) r.pressure *= 1 + 0.35 * k
      if (r.flow_rate != null) r.flow_rate *= 1 - 0.3 * k
      if (r.power_kw != null) r.power_kw *= 1 + 0.12 * k
      if (r.outlet_flow != null) {
        r.inlet_flow = r.flow_rate
        r.outlet_flow = r.flow_rate * 0.997
        r.inlet_pressure = r.pressure * 1.12
        r.outlet_pressure = r.pressure * 0.85
      }
      break
    case 'overheating':
      if (r.temperature != null) r.temperature *= 1 + 0.3 * k
      if (r.power_kw != null) r.power_kw *= 1 + 0.05 * k
      break
    case 'bearing_wear':
      if (r.vibration != null) r.vibration = r.vibration + (b.vibration ?? 2) * 2.4 * k
      if (r.temperature != null) r.temperature *= 1 + 0.1 * k
      break
    case 'stuck_sensor':
      r.temperature = fault.stuckValue ?? r.temperature
      break
    case 'energy_spike':
      if (r.power_kw != null) r.power_kw *= 1 + 0.28 * k
      break
    default:
      break
  }
  return r
}
