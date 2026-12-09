import { useState } from 'react'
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
    <div className={`rounded-xl border p-3  ${activeOn ? 'border-critical/50 bg-critical/10' : 'border-slate-200 bg-slate-50'}`}>
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50">
          <Icon size={16} className={activeOn ? 'text-[#B91C1C]' : 'text-blue-600'} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-900">{fault.label}</p>
          <p className="truncate text-[11px] text-slate-500">{fault.hint}</p>
        </div>
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className="field px-2 py-1 font-mono text-[11px]"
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
          className="btn btn-danger btn-sm"
        >
          {busy ? '…' : 'Inject'}
        </button>
      </div>
      {activeOn && <p className="mt-2 font-mono text-[11px] text-[#B91C1C]">Running on {activeOn}</p>}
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
        className="btn btn-secondary fixed bottom-6 left-6 z-40 shadow-sm lg:left-[17.5rem]"
      >
        <FlaskConical size={16} />
        Demo Mode
        {faultCount > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-[11px] text-white">{faultCount}</span>}
      </button>
      {open && (
          <div className="fixed bottom-20 left-4 z-50 w-[min(94vw,420px)] rounded-xl border border-slate-200 bg-white p-4 shadow-lg lg:left-[17.5rem]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Demo Mode</h2>
                <p className="text-[11px] text-slate-500">Inject a fault and watch detection, alerts and the Copilot react.</p>
              </div>
              <button onClick={() => setOpen(false)} className="text-slate-600 hover:text-slate-900" aria-label="Close demo panel">
                <X size={18} />
              </button>
            </div>

            {!USE_MOCKS && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-600">Data source</span>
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
              className="btn btn-secondary mt-3 w-full"
            >
              <RotateCcw size={14} /> Reset all to normal
            </button>
          </div>
      )}
    </>
  )
}
