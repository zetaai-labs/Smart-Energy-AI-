import { USE_MOCKS } from './api'
import { useLive } from '../store/live'

// True when the UI should use src/mocks (and client-side simulation) instead of the
// backend: VITE_USE_MOCKS=true, the user picked "Simulator", or the backend is offline.
export function usingMocks() {
  if (USE_MOCKS) return true
  return useLive.getState().source === 'simulator'
}

export function useUsingMocks() {
  const source = useLive((s) => s.source)
  return USE_MOCKS || source === 'simulator'
}
