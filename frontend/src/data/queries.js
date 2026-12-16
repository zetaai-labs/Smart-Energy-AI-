import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getJSON, USE_MOCKS } from '../lib/api'
import { useAlertStore } from '../store/alerts'
import { useLive } from '../store/live'
import {
  deriveAnomalies, deriveEnergyInsights, deriveForecast, deriveKpis, deriveMaintenance, derivePipeline, deriveTrends,
} from './derive'

// Contract endpoint with a fallback. When the backend is the data source the real
// endpoint is used; if it is missing or fails, the hook returns the contract-shaped
// sample derived from live readings and says so in `source`.
//
// Demo Mode faults simulated in the browser are invisible to the backend, so `merge`
// lets a hook overlay its browser-derived values for those assets on the API answer.
function useContract(key, path, sample, { interval = 5000, normalize = (d) => d, merge } = {}) {
  const backend = useLive((s) => s.source) === 'backend' && !USE_MOCKS
  const faults = useLive((s) => s.faults)
  const query = useQuery({
    queryKey: [key, path],
    queryFn: async () => normalize(await getJSON(path)),
    enabled: backend,
    retry: false,
    refetchInterval: (q) => (q.state.status === 'error' ? 60_000 : interval),
    refetchOnWindowFocus: false,
  })
  const faultIds = Object.keys(faults)
  if (backend && query.data) {
    const data = merge && faultIds.length ? merge(query.data, sample, new Set(faultIds)) : query.data
    return { data, source: 'api', loading: false, simulatedOverlay: !!(merge && faultIds.length) }
  }
  return { data: sample, source: 'sample', loading: backend && query.isLoading && !sample }
}

function useLiveSlices() {
  const assets = useLive((s) => s.assets)
  const latest = useLive((s) => s.latest)
  const history = useLive((s) => s.history)
  const source = useLive((s) => s.source)
  return { assets, latest, history, source }
}

// replace items of the faulted assets with the browser-derived ones
const overlay = (listKey, idKey) => (api, sample, ids) => ({
  ...api,
  [listKey]: [
    ...(api[listKey] ?? []).filter((x) => !ids.has(x[idKey])),
    ...(sample[listKey] ?? []).filter((x) => ids.has(x[idKey])),
  ],
})

export function useAnomalies() {
  const { assets, latest, history, source } = useLiveSlices()
  const faults = useLive((s) => s.faults)
  // flat lines are only suspicious when values normally move (simulator, or a stuck-sensor demo)
  const detectStuck = source === 'simulator' || Object.values(faults).some((f) => f.type === 'stuck_sensor')
  const sample = useMemo(() => deriveAnomalies(assets, latest, history, { detectStuck }), [assets, latest, history, detectStuck])
  const result = useContract('anomalies', '/api/anomalies', sample, {
    interval: 3000,
    normalize: (d) => (Array.isArray(d) ? { anomalies: d } : d),
    merge: overlay('anomalies', 'asset_id'),
  })
  const anomalies = [...(result.data.anomalies ?? [])].sort((a, b) => b.score - a.score)
  return { ...result, data: { ...result.data, anomalies } }
}

export function useAnomalyHeatmap(hours = 24) {
  const backend = useLive((s) => s.source) === 'backend' && !USE_MOCKS
  const query = useQuery({
    queryKey: ['anomaly-heatmap', hours],
    queryFn: () => getJSON(`/api/anomalies/heatmap?hours=${hours}`),
    enabled: backend,
    retry: false,
    refetchInterval: 60_000,
  })
  return backend && query.data ? { data: query.data, source: 'api' } : { data: null, source: 'sample' }
}

export function usePipeline() {
  const { assets, latest } = useLiveSlices()
  const sample = useMemo(() => derivePipeline(assets, latest), [assets, latest])
  return useContract('pipeline', '/api/pipeline/status', sample, { interval: 3000, merge: overlay('segments', 'segment_id') })
}

export function useMaintenance() {
  const { assets, latest } = useLiveSlices()
  const sample = useMemo(() => deriveMaintenance(assets, latest), [assets, latest])
  return useContract('maintenance', '/api/maintenance/predictions', sample, {
    interval: 10_000,
    normalize: (d) => (Array.isArray(d) ? { predictions: d } : d),
    merge: overlay('predictions', 'asset_id'),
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
  return useContract('energy-insights', '/api/analytics/energy-insights', sample, {
    interval: 10_000,
    // an energy spike simulated in the browser: use the browser numbers for everything
    merge: (api, s, ids) => ({ ...api, ...(s.waste.some((w) => ids.has(w.asset_id)) ? s : {}) }),
  })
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
  return useContract('trends', `/api/analytics/trends?days=${days}`, sample, { interval: 5 * 60_000 })
}

// Two periods (ISO strings); null = let the backend pick "last half vs the half before"
export function useHistoryCompare(periods) {
  const backend = useLive((s) => s.source) === 'backend' && !USE_MOCKS
  const qs = periods ? `?${new URLSearchParams(periods)}` : ''
  const query = useQuery({
    queryKey: ['history-compare', qs],
    queryFn: () => getJSON(`/api/analytics/history-compare${qs}`),
    enabled: backend,
    retry: false,
  })
  return backend && query.data ? { data: query.data, source: 'api', loading: false } : { data: null, source: 'sample', loading: backend && query.isLoading }
}

// Model card data (versions, F1/AUC, RUL MAE, forecast MAPE). Backend only: no sample.
export function useModelMetrics() {
  const backend = useLive((s) => s.source) === 'backend' && !USE_MOCKS
  const query = useQuery({
    queryKey: ['ml-metrics'],
    queryFn: () => getJSON('/api/ml/metrics'),
    enabled: backend,
    retry: false,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: false,
  })
  return backend ? query.data ?? null : null
}
