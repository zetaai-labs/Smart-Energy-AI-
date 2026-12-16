// Asset catalogue. Mirrors backend/app/db/seed.py so the UI works before /api/assets
// answers (and in mock mode). Live data from the backend always wins.

export const ASSETS = [
  { id: 'P-101', name: 'Crude Feed Pump A', asset_type: 'pump', location: 'Unit 1 - Crude Feed',
    baseline: { temperature: 62, pressure: 18, flow_rate: 320, vibration: 2.1, power_kw: 185 } },
  { id: 'P-102', name: 'Crude Feed Pump B', asset_type: 'pump', location: 'Unit 1 - Crude Feed',
    baseline: { temperature: 60, pressure: 17.5, flow_rate: 310, vibration: 2.0, power_kw: 180 } },
  { id: 'C-201', name: 'Gas Compression Unit', asset_type: 'compressor', location: 'Unit 2 - Gas Compression',
    baseline: { temperature: 95, pressure: 42, flow_rate: 1500, vibration: 3.2, power_kw: 950 } },
  { id: 'H-301', name: 'Process Heat Exchanger', asset_type: 'heat_exchanger', location: 'Unit 3 - Heat Exchange',
    baseline: { temperature: 285, pressure: 12, flow_rate: 410, vibration: 1.2, power_kw: 620 } },
  { id: 'M-401', name: 'Main Drive Motor', asset_type: 'motor', location: 'Unit 4 - Drive Systems',
    baseline: { temperature: 72, pressure: null, flow_rate: null, vibration: 2.6, power_kw: 450 } },
  { id: 'PL-1', name: 'Export Pipeline North', asset_type: 'pipeline', location: 'Pipeline Corridor - North',
    baseline: { temperature: 48, pressure: 55, flow_rate: 800, vibration: 0.6, power_kw: null } },
  { id: 'PL-2', name: 'Export Pipeline East', asset_type: 'pipeline', location: 'Pipeline Corridor - East',
    baseline: { temperature: 46, pressure: 52, flow_rate: 760, vibration: 0.6, power_kw: null } },
  { id: 'PL-3', name: 'Transfer Pipeline South', asset_type: 'pipeline', location: 'Pipeline Corridor - South',
    baseline: { temperature: 44, pressure: 48, flow_rate: 700, vibration: 0.5, power_kw: null } },
]

export const ASSET_IDS = ASSETS.map((a) => a.id)
export const assetById = (id) => ASSETS.find((a) => a.id === id)

export const METRICS = {
  temperature: { label: 'Temperature', unit: '°C', short: 'Temp', digits: 1 },
  pressure: { label: 'Pressure', unit: 'bar', short: 'Press', digits: 1 },
  flow_rate: { label: 'Flow rate', unit: 'm³/h', short: 'Flow', digits: 0 },
  vibration: { label: 'Vibration', unit: 'mm/s', short: 'Vib', digits: 2 },
  power_kw: { label: 'Power', unit: 'kW', short: 'Power', digits: 0 },
}
export const METRIC_KEYS = Object.keys(METRICS)

// Warning / critical limits as a fraction above baseline (vibration uses absolute ISO-style
// zones instead). Pressure and flow also alarm on the low side.
const LIMITS = {
  temperature: [1.12, 1.25],
  pressure: [1.15, 1.3],
  flow_rate: [1.15, 1.3],
  power_kw: [1.1, 1.2],
}

export function thresholds(asset, metric) {
  const base = asset?.baseline?.[metric]
  if (base == null) return null
  if (metric === 'vibration') return { base, warn: Math.max(base * 1.6, 4.5), crit: Math.max(base * 2.4, 7.1) }
  const [w, c] = LIMITS[metric]
  return { base, warn: base * w, crit: base * c, lowWarn: metric === 'temperature' ? null : base * (2 - w), lowCrit: metric === 'temperature' ? null : base * (2 - c) }
}

// 'ok' | 'medium' | 'critical' for one value
export function metricLevel(asset, metric, value) {
  const t = thresholds(asset, metric)
  if (!t || value == null) return 'ok'
  if (value >= t.crit || (t.lowCrit != null && value <= t.lowCrit)) return 'critical'
  if (value >= t.warn || (t.lowWarn != null && value <= t.lowWarn)) return 'medium'
  return 'ok'
}

export const TYPE_LABEL = {
  pump: 'Pump', compressor: 'Compressor', heat_exchanger: 'Heat exchanger', motor: 'Motor', pipeline: 'Pipeline',
}
