import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Command } from 'cmdk'
import { Bot, FlaskConical, RotateCcw, Tv } from 'lucide-react'
import { injectFault, resetDemo } from '../data/demo'
import { FAULTS } from '../data/simulator'
import { openCopilot } from '../features/copilot/copilotBus'
import { useLive, useUi } from '../store/live'
import { NAV } from './nav'

const itemClass =
  'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-300 data-[selected=true]:bg-cyan/10 data-[selected=true]:text-white'

// Ctrl+K / Cmd+K command menu
export default function CommandMenu() {
  const open = useUi((s) => s.commandOpen)
  const setOpen = useUi((s) => s.setCommandOpen)
  const setTvMode = useUi((s) => s.setTvMode)
  const setDemoOpen = useUi((s) => s.setDemoOpen)
  const openAsset = useUi((s) => s.openAsset)
  const assets = useLive((s) => s.assets)
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(!useUi.getState().commandOpen)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  const run = (fn) => () => {
    setOpen(false)
    fn()
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        if (!v) setSearch('')
      }}
      label="Command menu"
      overlayClassName="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm"
      contentClassName="fixed left-1/2 top-[14vh] z-[71] w-[min(94vw,580px)] -translate-x-1/2 overflow-hidden rounded-2xl border border-white/10 bg-[#0B1120]/95 shadow-2xl backdrop-blur-xl"
    >
      <Command.Input
        value={search}
        onValueChange={setSearch}
        placeholder="Go to a page, find an asset, inject a fault, or ask the Copilot…"
        className="w-full border-b border-white/[0.08] bg-transparent px-4 py-3.5 text-sm text-white outline-none placeholder:text-slate-500"
      />
      <Command.List className="max-h-[56vh] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 text-center text-sm text-slate-500">No results.</Command.Empty>
        {search.trim().length > 2 && (
          <Command.Item
            forceMount
            value={`ask copilot ${search}`}
            onSelect={run(() => openCopilot({ question: search.trim() }))}
            className={itemClass}
          >
            <Bot size={15} className="text-cyan" /> Ask Copilot: <span className="truncate text-white">“{search.trim()}”</span>
          </Command.Item>
        )}
        <Command.Group heading="Pages" className="text-[11px] text-slate-500 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Command.Item key={to} value={`page ${label}`} onSelect={run(() => navigate(to))} className={itemClass}>
              <Icon size={15} className="text-slate-500" /> {label}
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading="Assets" className="text-[11px] text-slate-500 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5">
          {assets.map((a) => (
            <Command.Item key={a.id} value={`asset ${a.id} ${a.name}`} onSelect={run(() => openAsset(a.id))} className={itemClass}>
              <span className="w-12 font-mono text-xs text-cyan">{a.id}</span> {a.name}
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading="Actions" className="text-[11px] text-slate-500 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5">
          <Command.Item value="ask copilot ai" onSelect={run(() => openCopilot({}))} className={itemClass}>
            <Bot size={15} className="text-slate-500" /> Ask the AI Copilot
          </Command.Item>
          <Command.Item value="tv wall mode" onSelect={run(() => setTvMode(true))} className={itemClass}>
            <Tv size={15} className="text-slate-500" /> Start TV / Wall mode
          </Command.Item>
          <Command.Item value="demo mode panel" onSelect={run(() => setDemoOpen(true))} className={itemClass}>
            <FlaskConical size={15} className="text-slate-500" /> Open Demo Mode panel
          </Command.Item>
          {Object.entries(FAULTS).map(([type, f]) => (
            <Command.Item key={type} value={`inject fault ${f.label}`} onSelect={run(() => injectFault(type))} className={itemClass}>
              <FlaskConical size={15} className="text-critical" /> Inject {f.label.toLowerCase()} on {f.target}
            </Command.Item>
          ))}
          <Command.Item value="reset demo normal" onSelect={run(resetDemo)} className={itemClass}>
            <RotateCcw size={15} className="text-slate-500" /> Reset demo
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  )
}
