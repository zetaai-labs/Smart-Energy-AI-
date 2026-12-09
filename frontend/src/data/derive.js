// Sample data in the API-contract shape (docs/api.md), derived from the live readings.
// Used where a backend endpoint is not built yet, or in mock / simulator mode.
// Pages label it "Sample data" so nobody mistakes it for a model output.

import { METRIC_KEYS, metricLevel, thresholds } from './assets'

export const TARIFF_INR_PER_KWH = 8.5
const RANK = { ok: 0, low: 1, medium: 2, high: 3, critical: 4 }
export const worst = (a, b) => (RANK[a] >= RANK[b] ? a : b)

// --- health ---------------------------------------------------------------

// 0..1 deviation of one metric: 0 at baseline, 1 at the critical limit
function deviation(asset, metric, value) {
  const t = thresholds(asset, metric)
  if (!t || value == null) return 0
  if (value >= t.base) return Math.max(0, (value - t.base) / (t.crit - t.base))
  if (t.lowCrit == null) return 0
  return Math.max(0, (t.base - value) / (t.base - t.lowCrit))
}

export function assetStatus(asset, reading) {
  if (!reading) return 'ok'
  let level = 'ok'
  let warnings = 0
  for (const m of METRIC_KEYS) {
    const l = metricLevel(asset, m, reading[m])
    if (l === 'medium') warnings++
    level = worst(level, l)
  }
  if (asset.asset_type === 'pipeline' && reading.inlet_flow) {
    const loss = (reading.inlet_flow - reading.outlet_flow) / reading.inlet_flow
    if (loss > 0.08) level = 'critical'
    else if (loss > 0.03) level = worst(level, 'high')
  }
  if (level === 'medium' && warnings >= 2) level = 'high'
  return level
}

export function healthScore(asset, reading) {
  if (!reading) return null
  let penalty = 0
  for (const m of METRIC_KEYS) penalty += Math.min(1.2, deviation(asset, m, reading[m])) ** 1.5 * 38
  if (asset.asset_type === 'pipeline' && reading.inlet_flow) {
    penalty += Math.max(0, (reading.inlet_flow - reading.outlet_flow) / reading.inlet_flow - 0.005) * 500
  }
  return Math.max(0, Math.min(100, Math.round(99 - penalty)))
}

export function plantHealth(assets, latest) {
  const scores = assets.map((a) => healthScore(a, latest[a.id])).filter((s) => s != null)
  if (!scores.length) return null
  return Math.round(scores.reduce((s, x) => s + x, 0) / scores.length)
}

// --- anomalies (GET /api/anomalies) ---------------------------------------

const TYPE_BY_METRIC = { temperature: 'overheating', pressure: 'pressure_anomaly', flow_rate: 'flow_anomaly', vibration: 'high_vibration', power_kw: 'energy_spike' }

// Plan bands on the 0-100 scale: 60-70 low, 70-80 medium, 80-90 high, 90+ critical
// (same as backend/app/services/plant.py)
function severityFromScore(score) {
  if (score >= 0.9) return 'critical'
  if (score >= 0.8) return 'high'
  if (score >= 0.7) return 'medium'
  if (score >= 0.6) return 'low'
  return null
}

// 5 % missing flow -> 0.75 (medium), 8 % -> 0.90 (critical)
const leakScore = (loss) => (loss > 0.02 ? Math.min(0.99, 0.5 + loss * 5) : 0)

export function anomalyScore(asset, reading) {
  if (!reading) return { score: 0, type: null, features: {} }
  let top = { score: 0, metric: null }
  const features = {}
  for (const m of METRIC_KEYS) {
    const d = deviation(asset, m, reading[m])
    if (reading[m] != null) features[m] = +reading[m].toFixed(2)
    if (d > top.score) top = { score: d, metric: m }
  }
  let type = top.metric ? TYPE_BY_METRIC[top.metric] : null
  // 0.30 at baseline, ~0.6 at the warning limit, 0.92 at the critical (hard) limit
  let score = Math.min(0.99, 0.3 + top.score * 0.62)
  if (asset.asset_type === 'pipeline' && reading.inlet_flow) {
    const loss = (reading.inlet_flow - reading.outlet_flow) / reading.inlet_flow
    features.flow_loss_pct = +(loss * 100).toFixed(2)
    const leak = leakScore(loss)
    if (leak > score) {
      score = leak
      type = 'leak'
    }
  }
  return { score: +score.toFixed(3), type, features }
}

function isFlat(list, metric) {
  if (!list || list.length < 8) return false
  const tail = list.slice(-8).map((r) => r[metric])
  return tail.every((v) => v != null && v === tail[0])
}

export function deriveAnomalies(assets, latest, history, { detectStuck }) {
  const anomalies = []
  for (const a of assets) {
    const r = latest[a.id]
    if (!r) continue
    let { score, type, features } = anomalyScore(a, r)
    if (detectStuck && isFlat(history[a.id], 'temperature')) {
      score = Math.max(score, 0.82) // stuck sensor = High
      type = 'stuck_sensor'
      features = { ...features, temperature_std_16s: 0 }
    }
    const severity = severityFromScore(score)
    if (severity) anomalies.push({ asset_id: a.id, score, severity, type, features, detected_at: new Date(r.ts).toISOString() })
  }
  return { anomalies: anomalies.sort((x, y) => y.score - x.score) }
}

export { severityFromScore }

// --- pipeline (GET /api/pipeline/status) ---------------------------------

export function derivePipeline(assets, latest) {
  const segments = assets
    .filter((a) => a.asset_type === 'pipeline')
    .map((a) => {
      const r = latest[a.id]
      if (!r) return { segment_id: a.id, name: a.name, flow_in: null, flow_out: null, pressure_drop: null, state: 'unknown', leak_position: null }
      const flowIn = r.inlet_flow ?? r.flow_rate
      const flowOut = r.outlet_flow ?? r.flow_rate
      const pIn = r.inlet_pressure ?? r.pressure
      const pOut = r.outlet_pressure ?? r.pressure
      const loss = flowIn ? (flowIn - flowOut) / flowIn : 0
      const drop = pIn - pOut
      const baseDrop = (a.baseline.pressure ?? 50) * 0.036
      let state = 'normal'
      if (loss > 0.06) state = 'leak'
      else if (drop > baseDrop * 3) state = 'blockage'
      else if (loss > 0.02 || drop > baseDrop * 1.8) state = 'warning'
      // where the pressure profile breaks: a bigger outlet drop moves the leak downstream
      const leakPos = state === 'leak' ? Math.min(0.9, Math.max(0.1, 0.35 + (drop / (pIn || 1)) * 1.2)) : null
      return {
        segment_id: a.id, name: a.name,
        flow_in: +flowIn.toFixed(1), flow_out: +flowOut.toFixed(1),
        inlet_pressure: +pIn.toFixed(2), outlet_pressure: +pOut.toFixed(2),
        pressure_drop: +drop.toFixed(2), flow_loss_pct: +(loss * 100).toFixed(2),
        state, leak_position: leakPos == null ? null : +leakPos.toFixed(2),
      }
    })
  return { segments }
}

// --- maintenance (GET /api/maintenance/predictions) ----------------------

const REASON_TEXT = {
  vibration: (v, b) => `Vibration ${v.toFixed(2)} mm/s vs normal ${b.toFixed(1)} mm/s`,
  temperature: (v, b) => `Temperature ${v.toFixed(0)} °C vs normal ${b.toFixed(0)} °C`,
  pressure: (v, b) => `Pressure ${v.toFixed(1)} bar vs normal ${b.toFixed(1)} bar`,
  flow_rate: (v, b) => `Flow ${v.toFixed(0)} m³/h vs normal ${b.toFixed(0)} m³/h`,
  power_kw: (v, b) => `Power ${v.toFixed(0)} kW vs normal ${b.toFixed(0)} kW`,
}
const WEIGHT = { vibration: 1.4, temperature: 1.1, pressure: 0.7, flow_rate: 0.5, power_kw: 0.6 }
const ACTION = {
  vibration: ['Inspect bearings and alignment', 'SOP-MT-01'],
  temperature: ['Check cooling and reduce duty', 'SOP-HX-01'],
  pressure: ['Inspect for blockage, check valves', 'SOP-PL-02'],
  flow_rate: ['Verify flow meters and valves', 'SOP-PL-01'],
  power_kw: ['Check motor load and efficiency', 'SOP-EN-01'],
}
const PRIORITY = { critical: ['P1', 2], high: ['P2', 24], medium: ['P3', 72], low: ['P4', null] }

export function derivePrediction(asset, reading, now = Date.now()) {
  if (!reading) return null
  const contributions = METRIC_KEYS.filter((m) => reading[m] != null && asset.baseline[m] != null).map((m) => {
    const d = deviation(asset, m, reading[m])
    return { feature: m, impact: +(d * WEIGHT[m] * 0.32 - 0.01).toFixed(3), text: REASON_TEXT[m](reading[m], asset.baseline[m]) }
  })
  const z = contributions.reduce((s, c) => s + Math.max(0, c.impact), 0)
  const prob = Math.min(0.98, 0.03 + 1 - Math.exp(-z * 2.2))
  const risk = prob >= 0.75 ? 'critical' : prob >= 0.5 ? 'high' : prob >= 0.25 ? 'medium' : 'low'
  const rul = Math.max(2, Math.round(720 * Math.exp(-z * 3.2)))
  const reasons = contributions.sort((a, b) => b.impact - a.impact).slice(0, 4)
  const top = reasons[0]
  const [priority, within] = PRIORITY[risk]
  const [action, sop] = ACTION[top?.feature] ?? ['Routine inspection', 'SOP-MT-02']
  const due = within ? new Date(now + within * 3600_000) : null
  return {
    asset_id: asset.id,
    failure_prob: +prob.toFixed(3),
    rul_hours: rul,
    rul_capped: rul >= 720,
    risk,
    top_reasons: reasons,
    recommendation: risk === 'low'
      ? { action: 'No action needed. Continue routine maintenance.', priority, issue: null, sop: 'SOP-MT-02', due_by: null, window_start: null, window_end: null }
      : {
          action: `${action} within ${within} h`, priority, issue: top.text, sop,
          due_by: due.toISOString(),
          window_start: new Date(now + within * 0.5 * 3600_000).toISOString(),
          window_end: due.toISOString(),
        },
  }
}

export function deriveMaintenance(assets, latest) {
  return { predictions: assets.map((a) => derivePrediction(a, latest[a.id])).filter(Boolean) }
}

// --- energy forecast (GET /api/forecast/energy) --------------------------

// deterministic pseudo-random so the sample does not jump on every render
function seeded(i) {
  const x = Math.sin(i * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function dailyShape(hour) {
  return 1 + 0.09 * Math.sin(((hour - 8) / 24) * 2 * Math.PI) + (hour >= 18 && hour <= 21 ? 0.06 : 0)
}

export function deriveForecast(baseKw, horizonHours = 168) {
  const base = baseKw || 2385
  const start = new Date()
  start.setMinutes(0, 0, 0)
  const points = []
  for (let h = 1; h <= horizonHours; h++) {
    const ds = new Date(start.getTime() + h * 3600_000)
    const weekend = [0, 6].includes(ds.getDay()) ? 0.95 : 1
    const yhat = base * dailyShape(ds.getHours()) * weekend * (1 + (seeded(h) - 0.5) * 0.02)
    const band = base * (0.025 + 0.0002 * h)
    points.push({ ds: ds.toISOString(), yhat: +yhat.toFixed(1), yhat_lower: +(yhat - band).toFixed(1), yhat_upper: +(yhat + band).toFixed(1) })
  }
  const actual = []
  for (let h = 47; h >= 0; h--) {
    const ds = new Date(start.getTime() - h * 3600_000)
    actual.push({ ds: ds.toISOString(), y: +(base * dailyShape(ds.getHours()) * (1 + (seeded(1000 + h) - 0.5) * 0.04)).toFixed(1) })
  }
  const threshold = base * 1.12
  const peak_warnings = []
  let cur = null
  for (const p of points) {
    if (p.yhat_upper >= threshold) {
      if (cur) {
        cur.end = p.ds
        cur.max_kw = Math.max(cur.max_kw, p.yhat_upper)
      } else cur = { start: p.ds, end: p.ds, max_kw: p.yhat_upper }
    } else if (cur) {
      peak_warnings.push(cur)
      cur = null
    }
  }
  if (cur) peak_warnings.push(cur)
  for (const w of peak_warnings) w.message = `Peak load up to ${w.max_kw.toFixed(0)} kW expected`
  const energy = points.reduce((s, p) => s + p.yhat, 0)
  const peak = points.reduce((m, p) => (p.yhat > m.yhat ? p : m), points[0])
  return {
    generated_at: new Date().toISOString(), horizon_hours: horizonHours, unit: 'kW', points, actual,
    peak_threshold_kw: +threshold.toFixed(1), peak_warnings,
    summary: { avg_kw: +(energy / points.length).toFixed(1), peak_kw: peak.yhat, peak_at: peak.ds, energy_kwh: Math.round(energy), cost_inr: Math.round(energy * TARIFF_INR_PER_KWH), tariff_inr_per_kwh: TARIFF_INR_PER_KWH },
    mape: 4.8, model_version: 'sample', data_source: 'sample',
  }
}

// --- energy insights (GET /api/analytics/energy-insights) -----------------

export function deriveEnergyInsights(assets, latest) {
  const consumers = assets
    .filter((a) => latest[a.id]?.power_kw != null)
    .map((a) => {
      const r = latest[a.id]
      const excess = Math.max(0, r.power_kw - a.baseline.power_kw * (r.flow_rate && a.baseline.flow_rate ? r.flow_rate / a.baseline.flow_rate : 1))
      return { asset_id: a.id, name: a.name, power_kw: +r.power_kw.toFixed(1), excess_kw: +excess.toFixed(1), flow_rate: r.flow_rate }
    })
    .sort((x, y) => y.power_kw - x.power_kw)
  const waste = consumers
    .filter((c) => c.excess_kw > 5)
    .map((c) => ({
      asset_id: c.asset_id, name: c.name, excess_kw: c.excess_kw,
      cost_inr_per_day: Math.round(c.excess_kw * 24 * TARIFF_INR_PER_KWH),
      reason: c.flow_rate != null ? 'High power while flow did not increase' : 'Power above normal for this load',
    }))
  return {
    top_consumers: consumers.slice(0, 3),
    waste,
    potential_savings_inr_per_day: waste.reduce((s, w) => s + w.cost_inr_per_day, 0),
    total_kw: +consumers.reduce((s, c) => s + c.power_kw, 0).toFixed(1),
  }
}

// --- KPIs (GET /api/analytics/kpis) ---------------------------------------

export function deriveKpis(assets, latest, alerts) {
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const a of alerts) if (a.status !== 'resolved' && bySeverity[a.severity] != null) bySeverity[a.severity]++
  const power = assets.reduce((s, a) => s + (latest[a.id]?.power_kw ?? 0), 0)
  const moved = assets.filter((a) => a.asset_type === 'pipeline').reduce((s, a) => s + (latest[a.id]?.flow_rate ?? 0), 0)
  const down = assets.filter((a) => assetStatus(a, latest[a.id]) === 'critical').length
  return {
    uptime_pct: +(99.4 - down * 0.6).toFixed(1),
    mtbf_hours: 412,
    mttr_hours: 3.6,
    alerts_by_severity: bySeverity,
    energy_intensity_kwh_per_m3: moved ? +(power / moved).toFixed(3) : null,
    power_kw: +power.toFixed(0),
    cost_inr_per_day: Math.round(power * 24 * TARIFF_INR_PER_KWH),
  }
}

// --- trends / history compare (GET /api/analytics/trends, /history-compare) -

export function deriveTrends(assets, days = 14) {
  const out = []
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const basePower = assets.reduce((s, a) => s + (a.baseline.power_kw ?? 0), 0)
  for (let d = days - 1; d >= 0; d--) {
    const day = new Date(today.getTime() - d * 86400_000)
    const r = seeded(day.getDate() + day.getMonth() * 31)
    out.push({
      date: day.toISOString().slice(0, 10),
      energy_kwh: Math.round(basePower * 24 * (0.97 + r * 0.06)),
      throughput_m3: Math.round(2260 * 24 * (0.96 + seeded(day.getDate() * 7) * 0.06)),
      alerts: Math.round(r * 6),
      downtime_h: +(seeded(day.getDate() * 3) > 0.8 ? seeded(day.getDate()) * 3 : 0).toFixed(1),
      avg_temp: +(90 + r * 6).toFixed(1),
      avg_vibration: +(1.6 + seeded(day.getDate() * 5) * 0.5).toFixed(2),
    })
  }
  return { interval: 'day', points: out }
}

export function correlation(history, metrics) {
  const cols = metrics.map((m) => history.map((r) => r[m]))
  const n = history.length
  const mean = (c) => c.reduce((s, v) => s + (v ?? 0), 0) / n
  const corr = (a, b) => {
    const ma = mean(a)
    const mb = mean(b)
    let num = 0
    let da = 0
    let db = 0
    for (let i = 0; i < n; i++) {
      const x = (a[i] ?? ma) - ma
      const y = (b[i] ?? mb) - mb
      num += x * y
      da += x * x
      db += y * y
    }
    return da && db ? num / Math.sqrt(da * db) : 0
  }
  return metrics.map((_, i) => metrics.map((__, j) => +corr(cols[i], cols[j]).toFixed(2)))
}
