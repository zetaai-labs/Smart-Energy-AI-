import { create } from 'zustand'

// Alerts shared by the whole app: one poller (AlertWatcher in the layout) fills it,
// every page reads it.
export const useAlertStore = create((set) => ({
  alerts: [],
  loading: true,
  error: null,
  critical: null, // the alert shown in the global critical overlay
  setAlerts: (alerts) => set({ alerts, error: null, loading: false }),
  setError: (error) => set({ error, loading: false }),
  patch: (id, patch) => set((s) => ({ alerts: s.alerts.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
  setCritical: (critical) => set({ critical }),
}))
