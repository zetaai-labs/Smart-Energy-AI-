import { create } from 'zustand'
import { ASSETS } from '../data/assets'

const HISTORY_POINTS = 600 // 10 minutes at one reading per second
const PREF_KEY = 'petrosense_source'

// Live plant state shared by every page.
//   source     : where readings come from right now ('connecting' | 'backend' | 'simulator')
//   preference : what the user picked in Demo Mode ('auto' | 'backend' | 'simulator')
//   faults     : Demo Mode faults that are simulated in the browser, by asset id
export const useLive = create((set, get) => ({
  source: 'connecting',
  preference: localStorage.getItem(PREF_KEY) || 'auto',
  backendOnline: null,
  wsConnected: false,
  assets: ASSETS,
  latest: {},
  history: {},
  faults: {},
  lastUpdate: null,

  setPreference: (preference) => {
    localStorage.setItem(PREF_KEY, preference)
    set({ preference })
  },
  setSource: (source) => {
    if (get().source !== source) set({ source, latest: {}, history: {} })
  },
  setBackendOnline: (backendOnline) => set({ backendOnline }),
  setWsConnected: (wsConnected) => set({ wsConnected }),
  setAssets: (list) => {
    if (!Array.isArray(list) || !list.length) return
    // keep local baselines when the API leaves fields out
    const merged = list.map((a) => {
      const local = ASSETS.find((x) => x.id === a.id)
      return { ...local, ...a, baseline: { ...local?.baseline, ...(a.metadata?.baseline ?? a.baseline) } }
    })
    set({ assets: merged })
  },

  pushReadings: (readings) => {
    const { latest, history } = get()
    const nextLatest = { ...latest }
    const nextHistory = { ...history }
    for (const r of readings) {
      const prev = nextHistory[r.asset_id] ?? []
      if (prev.length && prev[prev.length - 1].ts === r.ts) continue
      nextLatest[r.asset_id] = r
      const list = prev.length >= HISTORY_POINTS ? prev.slice(prev.length - HISTORY_POINTS + 1) : prev.slice()
      list.push(r)
      nextHistory[r.asset_id] = list
    }
    set({ latest: nextLatest, history: nextHistory, lastUpdate: Date.now() })
  },

  startFault: (assetId, type, extra = {}) =>
    set((s) => ({ faults: { ...s.faults, [assetId]: { type, startedAt: Date.now(), ...extra } } })),
  clearFault: (assetId) =>
    set((s) => {
      const faults = { ...s.faults }
      delete faults[assetId]
      return { faults }
    }),
  clearFaults: () => set({ faults: {} }),
}))

// UI state: TV mode, panels, command menu
export const useUi = create((set) => ({
  tvMode: false,
  demoOpen: false,
  commandOpen: false,
  sidebarOpen: false,
  assetDrawer: null, // asset id shown in the global asset drawer
  setTvMode: (tvMode) => set({ tvMode }),
  setDemoOpen: (demoOpen) => set({ demoOpen }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  openAsset: (assetDrawer) => set({ assetDrawer }),
}))
