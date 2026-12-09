import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getJSON, USE_MOCKS } from '../lib/api'
import { useAlertStore } from '../store/alerts'
import { useLive } from '../store/live'
import {
  deriveAnomalies, deriveEnergyInsights, deriveForecast, deriveKpis, deriveMaintenance, derivePipeline, deriveTrends,
} from './derive'

// Contract endpoint with a fallback. When the backend is the data source the real
// endpoint is tried first; if it is missing (404) or fails, the hook returns the
// contract-shaped sample derived from live readings and says so in `source`.
function useContract(key, path, sample, { interval = 5000, normalize = (d) => d } = {}) {
  const backend = useLive((s) => s.source) === 'backend' && !USE_MOCKS
  const query = useQuery({
    queryKey: [key, path],
    queryFn: async () => normalize(await getJSON(path)),
    enabled: backend,
    retry: false,
    refetchInterval: (q) => (q.state.status === 'error' ? 60_000 : interval),
    refetchOnWindowFocus: false,
  })
  if (backend && query.data) return { data: query.data, source: 'api', loading: false }
  return { data: sample, source: 'sample', loading: backend && query.isLoading && !sample }
}

function useLiveSlices() {
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const history = useLive((s) => s.history)
  const source = useLive((s) => s.source)
  return { assets, latest, history, source }
}

export function useAnomalies() {
  const { assets, latest, history, source } = useLiveSlices()
  const faults = useLive((s) => s.faults)
  // flat lines are only suspicious when values normally move (simulator, or a stuck-sensor demo)
  const detectStuck = source === 'simulator' || Object.values(faults).some((f) => f.type === 'stuck_sensor')
  const sample = useMemo(() => deriveAnomalies(assets, latest, history, { detectStuck }), [assets, latest, history, detectStuck])
  return useContract('anomalies', '/api/anomalies', sample, {
    normalize: (d) => (Array.isArray(d) ? { anomalies: d } : d),
  })
}

export function usePipeline() {
  const { assets, latest } = useLiveSlices()
  const sample = useMemo(() => derivePipeline(assets, latest), [assets, latest])
  return useContract('pipeline', '/api/pipeline/status', sample, { interval: 3000 })
}

export function useMaintenance() {
  const { assets, latest } = useLiveSlices()
  const sample = useMemo(() => deriveMaintenance(assets, latest), [assets, latest])
  return useContract('maintenance', '/api/maintenance/predictions', sample, {
    interval: 10_000,
    normalize: (d) => (Array.isArray(d) ? { predictions: d } : d),
  })
}

export function useForecast(horizon = '7d') {
  const assets = useLive((s) => s.assets)
  const basePower = assets.reduce((s, a) => s + (a.baseline?.power_kw ?? 0), 0)
  const hours = horizon.endsWith('d') ? parseInt(horizon, 10) * 24 : parseInt(horizon, 10)
  const sample = useMemo(() => deriveForecast(basePower, hours), [basePower, hours])
  return useContract('forecast', `/api/forecast/energy?horizon=${horizon}`, sample, { interval: 15 * 60_000 })
}

export function useEnergyInsights() {
  const { assets, latest } = useLiveSlices()
  const sample = useMemo(() => deriveEnergyInsights(assets, latest), [assets, latest])
  return useContract('energy-insights', '/api/analytics/energy-insights', sample, { interval: 15_000 })
}

export function useKpis() {
  const { assets, latest } = useLiveSlices()
  const alerts = useAlertStore((s) => s.alerts)
  const sample = useMemo(() => deriveKpis(assets, latest, alerts), [assets, latest, alerts])
  return useContract('kpis', '/api/analytics/kpis', sample, { interval: 15_000 })
}

export function useTrends(days = 14) {
  const assets = useLive((s) => s.assets)
  const sample = useMemo(() => deriveTrends(assets, days), [assets, days])
  return useContract('trends', `/api/analytics/trends?interval=day`, sample, { interval: 5 * 60_000 })
}
