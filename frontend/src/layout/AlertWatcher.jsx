import { useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import CriticalAlertOverlay from '../features/alerts/CriticalAlertOverlay'
import { pollAlertsNow, useAlertPoller } from '../features/alerts/useAlerts'
import { deriveAnomalies } from '../data/derive'
import { playAlarm } from '../lib/alarmSound'
import { mockAddAlert, mockAlerts, mockUpdateAlert } from '../mocks/alerts'
import { useAlertStore } from '../store/alerts'
import { useLive } from '../store/live'

const TEMPLATES = {
  leak: (a, f) => ({
    title: 'Possible leak', alert_type: 'pipeline_leak',
    message: `Outlet flow ${f.flow_loss_pct ?? '?'}% lower than inlet; outlet pressure falling.`,
    recommended_action: `Isolate ${a} valves and dispatch a field crew (SOP-PL-01)`,
  }),
  overheating: (a, f) => ({
    title: 'Temperature high', alert_type: 'overheating',
    message: `Temperature ${f.temperature} °C is well above normal and rising.`,
    recommended_action: 'Reduce duty 10-20% and check cooling (SOP-HX-01)',
  }),
  high_vibration: (a, f) => ({
    title: 'High vibration', alert_type: 'high_vibration',
    message: `Vibration ${f.vibration} mm/s, far above normal. Bearing wear pattern.`,
    recommended_action: 'Plan bearing inspection; stop if above 7.1 mm/s (SOP-MT-01)',
  }),
  pressure_anomaly: (a, f) => ({
    title: 'Pressure abnormal', alert_type: 'high_pressure',
    message: `Pressure ${f.pressure} bar with reduced flow. Possible blockage.`,
    recommended_action: 'Check strainers and valve positions (SOP-PL-02)',
  }),
  flow_anomaly: (a, f) => ({
    title: 'Flow abnormal', alert_type: 'flow_anomaly',
    message: `Flow ${f.flow_rate} m³/h outside the normal band.`,
    recommended_action: 'Verify flow meters and upstream valves',
  }),
  energy_spike: (a, f) => ({
    title: 'Energy spike', alert_type: 'energy_spike',
    message: `Power ${f.power_kw} kW above normal with no matching flow change.`,
    recommended_action: 'Check motor load, fouling and recycle valves (SOP-EN-01)',
  }),
  stuck_sensor: () => ({
    title: 'Sensor not changing', alert_type: 'stuck_sensor',
    message: 'Temperature reading has not changed for 16 s. The sensor may be stuck.',
    recommended_action: 'Cross-check with a hand-held reading; raise an instrument work order',
  }),
}

// Raises alerts for faults simulated in the browser (the backend alert engine cannot see them)
function useLocalAlertEngine() {
  useEffect(() => {
    const id = setInterval(() => {
      const { assets, latest, history, faults, source } = useLive.getState()
      if (source === 'connecting') return
      const watched = assets.filter((a) => source === 'simulator' || faults[a.id])
      if (!watched.length) return
      const detectStuck = Object.values(faults).some((f) => f.type === 'stuck_sensor')
      const { anomalies } = deriveAnomalies(watched, latest, history, { detectStuck })
      const open = mockAlerts().filter((a) => a.local && a.status !== 'resolved')
      let changed = false
      for (const an of anomalies) {
        if (!['critical', 'high'].includes(an.severity)) continue
        const tpl = (TEMPLATES[an.type] ?? TEMPLATES.flow_anomaly)(an.asset_id, an.features)
        const existing = open.find((a) => a.asset_id === an.asset_id && a.alert_type === tpl.alert_type)
        if (!existing) {
          mockAddAlert({ asset_id: an.asset_id, severity: an.severity, ...tpl })
          changed = true
        } else if (an.severity === 'critical' && existing.severity !== 'critical') {
          // escalate in place (high -> critical) with the latest numbers
          mockUpdateAlert(existing.id, { severity: 'critical', message: tpl.message, status: 'open' })
          changed = true
        }
      }
      if (changed) pollAlertsNow()
    }, 1000)
    return () => clearInterval(id)
  }, [])
}

// Global alert loop: polls alerts, rings + shows a popup on new critical alerts on any page.
export default function AlertWatcher() {
  const navigate = useNavigate()
  const critical = useAlertStore((s) => s.critical)
  const setCritical = useAlertStore((s) => s.setCritical)

  const onNewCritical = useCallback(
    (alert) => {
      setCritical(alert)
      playAlarm()
      toast.error(`${alert.asset_id}: ${alert.title}`, { description: alert.message })
    },
    [setCritical],
  )
  useAlertPoller(onNewCritical)
  useLocalAlertEngine()

  const dismiss = useCallback(() => setCritical(null), [setCritical])
  return (
    <CriticalAlertOverlay
      alert={critical}
      onDismiss={dismiss}
      onView={(a) => {
        setCritical(null)
        navigate(`/alerts?alert=${a.id}`)
      }}
    />
  )
}
