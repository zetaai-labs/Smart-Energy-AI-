import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Droplets, Flame, FlaskConical, Gauge, Lock, RotateCcw, Waves, X, Zap } from 'lucide-react'
import { injectFault, resetDemo } from '../data/demo'
import { FAULTS } from '../data/simulator'
import { USE_MOCKS } from '../lib/api'
import { useLive, useUi } from '../store/live'
import { Segmented } from '../components/ui'

const ICONS = { leak: Droplets, blockage: Gauge, overheating: Flame, bearing_wear: Waves, stuck_sensor: Lock, energy_spike: Zap }

function FaultRow({ type }) {
  const fault = FAULTS[type]
  const assets = useLive((s) => s.assets)
  // select a primitive (the asset id), never a new array: a fresh object each call loops forever
  const activeOn = useLive((s) => Object.keys(s.faults).find((id) => s.faults[id].type === type) ?? null)
  const [target, setTarget] = useState(fault.target)
  const [busy, setBusy] = useState(false)
  const Icon = ICONS[type]
  const choices = type === 'leak' || type === 'blockage' ? assets.filter((a) => a.asset_type === 'pipeline') : assets

  return (
    <div className={`rounded-xl border p-3 transition ${activeOn ? 'border-critical/50 bg-critical/10' : 'border-white/[0.08] bg-white/[0.03]'}`}>
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5">
          <Icon size={16} className={activeOn ? 'text-[#FCA5A5]' : 'text-cyan'} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-white">{fault.label}</p>
          <p className="truncate text-[11px] text-slate-500">{fault.hint}</p>
        </div>
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className="rounded-md border border-white/10 bg-[#0B1120] px-1.5 py-1 font-mono text-[11px] text-slate-300"
          aria-label={`${fault.label} target asset`}
        >
          {choices.map((a) => <option key={a.id} value={a.id}>{a.id}</option>)}
        </select>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await injectFault(type, target)
            setBusy(false)
          }}
          className="rounded-lg bg-critical/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-critical disabled:opacity-50"
        >
          {busy ? '…' : 'Inject'}
        </button>
      </div>
      {activeOn && <p className="mt-2 font-mono text-[11px] text-[#FCA5A5]">Running on {activeOn}</p>}
    </div>
  )
}

// Floating Demo Mode panel: one-click faults for the live demo (plan special feature)
export default function DemoPanel() {
  const open = useUi((s) => s.demoOpen)
  const setOpen = useUi((s) => s.setDemoOpen)
  const preference = useLive((s) => s.preference)
  const setPreference = useLive((s) => s.setPreference)
  const source = useLive((s) => s.source)
  const faultCount = useLive((s) => Object.keys(s.faults).length)

  return (
    <>
      <button
        onClick={() => setOpen(!open)}
        className="fixed bottom-6 left-6 z-40 flex items-center gap-2 rounded-full border border-white/10 bg-[#0B1120]/90 px-4 py-3 text-sm font-semibold text-white shadow-lg backdrop-blur-xl transition hover:border-critical/50 lg:left-[17.5rem]"
      >
        <FlaskConical size={16} className="text-critical" />
        Demo Mode
        {faultCount > 0 && <span className="h-2 w-2 rounded-full bg-critical blink" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed bottom-24 left-4 z-50 w-[min(94vw,420px)] rounded-2xl border border-white/10 bg-[#0B1120]/95 p-4 shadow-2xl backdrop-blur-xl lg:left-[17.5rem]"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-white">Demo Mode</h2>
                <p className="text-[11px] text-slate-500">Inject a fault and watch detection, alerts and the Copilot react.</p>
              </div>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-white" aria-label="Close demo panel">
                <X size={18} />
              </button>
            </div>

            {!USE_MOCKS && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400">Data source</span>
                <Segmented
                  value={preference}
                  onChange={setPreference}
                  options={[{ id: 'auto', label: 'Auto' }, { id: 'backend', label: 'Backend' }, { id: 'simulator', label: 'Simulator' }]}
                />
              </div>
            )}
            <p className="mt-1 text-right text-[10px] text-slate-500">Using: {source}</p>

            <div className="mt-3 max-h-[52vh] space-y-2 overflow-y-auto pr-1">
              {Object.keys(FAULTS).map((t) => <FaultRow key={t} type={t} />)}
            </div>
            <button
              onClick={resetDemo}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 py-2 text-sm text-slate-200 hover:bg-white/5"
            >
              <RotateCcw size={14} /> Reset all to normal
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
