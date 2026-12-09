// Mock alerts matching GET /api/alerts (docs/api.md). Used when VITE_USE_MOCKS=true.

const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString()

let alerts = [
  {
    id: 412, asset_id: 'PL-3', severity: 'critical', status: 'open', alert_type: 'pipeline_leak',
    title: 'Possible leak', message: 'Outlet flow 12% lower than inlet for 14 s; outlet pressure falling.',
    recommended_action: 'Isolate PL-3 valves, dispatch field crew', email_sent: true, created_at: minutesAgo(2),
  },
  {
    id: 411, asset_id: 'P-101', severity: 'high', status: 'ack', alert_type: 'high_vibration',
    title: 'High vibration', message: 'Vibration 5.1 mm/s, up 22% in 6 h (normal 2.1 mm/s).',
    recommended_action: 'Plan bearing replacement within 24 h', email_sent: true, created_at: minutesAgo(38),
    acknowledged_by: 'demo_operator', acknowledged_at: minutesAgo(30),
  },
  {
    id: 410, asset_id: 'H-301', severity: 'medium', status: 'open', alert_type: 'overheating',
    title: 'Heater temperature rising', message: 'Outlet temperature 296 °C, rising 1.2 °C/min.',
    recommended_action: 'Reduce heater duty 10-20% and watch the trend', email_sent: false, created_at: minutesAgo(65),
  },
  {
    id: 409, asset_id: 'C-201', severity: 'low', status: 'resolved', alert_type: 'energy_spike',
    title: 'Energy spike', message: 'Power 1012 kW, 6.5% above normal with no flow change.',
    recommended_action: 'Check for fouling and recycle valve leakage', email_sent: false, created_at: minutesAgo(300),
    resolved_by: 'demo_operator', resolved_at: minutesAgo(240), resolution_note: 'Recycle valve re-seated',
  },
]

export function mockAlerts() {
  return structuredClone(alerts)
}

export function mockUpdateAlert(id, patch) {
  alerts = alerts.map((a) => (a.id === id ? { ...a, ...patch } : a))
  return { alert_id: id, ...patch }
}

export function mockAddAlert(alert) {
  alerts = [{ id: Math.max(...alerts.map((a) => a.id)) + 1, created_at: new Date().toISOString(), ...alert }, ...alerts]
}
