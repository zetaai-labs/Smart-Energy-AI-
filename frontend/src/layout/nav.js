import { Activity, Bell, Box, ChartColumn, LayoutDashboard, Radar, Route, Wrench, Zap } from 'lucide-react'

export const NAV = [
  { to: '/command-center', label: 'Command Center', icon: LayoutDashboard, desc: 'Plant overview, KPIs and live alerts' },
  { to: '/twin', label: 'Digital Twin', icon: Box, desc: 'Plant map with live status colours' },
  { to: '/sensors', label: 'Live Sensors', icon: Activity, desc: 'Streaming charts and gauges' },
  { to: '/anomalies', label: 'Anomaly Center', icon: Radar, desc: 'Anomaly scores, heatmap and AI explanations' },
  { to: '/pipeline', label: 'Pipeline Flow', icon: Route, desc: 'Flow assurance and leak location' },
  { to: '/maintenance', label: 'Predictive Maintenance', icon: Wrench, desc: 'Failure risk, RUL and SHAP reasons' },
  { to: '/energy', label: 'Energy & Forecast', icon: Zap, desc: '7-day forecast, peaks and waste' },
  { to: '/analytics', label: 'Analytics & Reports', icon: ChartColumn, desc: 'Trends, comparisons and export' },
  { to: '/alerts', label: 'Alerts Center', icon: Bell, desc: 'Timeline, acknowledge and resolve' },
]

// TV / Wall mode rotates through these pages every 20 s
export const TV_PAGES = ['/command-center', '/twin', '/sensors', '/pipeline', '/maintenance', '/energy']
export const TV_INTERVAL_MS = 20_000

