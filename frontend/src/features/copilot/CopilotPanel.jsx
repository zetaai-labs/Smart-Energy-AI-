import { useEffect, useRef, useState } from 'react'
import AnswerText from './AnswerText'
import { onOpenCopilot } from './copilotBus'
import { useCopilotChat } from './useCopilotChat'

const TOOL_LABELS = {
  get_latest_readings: 'Reading live sensors',
  get_active_alerts: 'Checking active alerts',
  get_predictions: 'Checking failure predictions',
  get_forecast: 'Checking energy forecast',
}

function SparkIcon({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden>
      <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" strokeLinejoin="round" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" strokeLinejoin="round" />
    </svg>
  )
}

function SourceChips({ sources }) {
  if (!sources?.length) return null
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {sources.map((s) => (
        <span
          key={s.ref}
          title={`${s.title} › ${s.section} (${s.source}, match ${Math.round(s.score * 100)}%)`}
          className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300"
        >
          <span className="font-mono text-[#22D3EE]">{s.ref}</span>
          <span className="font-medium">{s.doc_id}</span>
          <span className="truncate text-slate-400">{s.section}</span>
        </span>
      ))}
    </div>
  )
}

function AssistantMessage({ m }) {
  const waiting = m.streaming && !m.content
  const uniqueTools = [...new Set(m.tools)]
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#22D3EE] to-[#3B82F6] text-[#070B14]">
        <SparkIcon />
      </div>
      <div className="min-w-0 flex-1 text-sm leading-relaxed text-slate-200">
        {uniqueTools.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {uniqueTools.map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5 rounded-md bg-[#3B82F6]/10 px-2 py-0.5 text-[11px] text-[#93C5FD]">
                <span className={`h-1.5 w-1.5 rounded-full bg-[#3B82F6] ${waiting ? 'animate-pulse' : ''}`} />
                {TOOL_LABELS[t] ?? t}
              </span>
            ))}
          </div>
        )}
        {waiting && (
          <div className="flex items-center gap-1 py-1" aria-label="Copilot is thinking">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#22D3EE]" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </div>
        )}
        {m.content && <AnswerText text={m.content} sources={m.sources} />}
        {m.streaming && m.content && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-[#22D3EE] align-middle" />}
        {m.degraded && (
          <p className="mt-2 text-[11px] text-[#F59E0B]">Answered without the AI model – live data and SOP text only.</p>
        )}
        {m.error && <p className="mt-2 rounded-md bg-[#EF4444]/10 px-2 py-1 text-xs text-[#FCA5A5]">{m.error}</p>}
        {!m.streaming && <SourceChips sources={m.sources} />}
      </div>
    </div>
  )
}

export default function CopilotPanel() {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [assetId, setAssetId] = useState(null)
  const { messages, busy, suggestions, send, stop, clear, refreshSuggestions } = useCopilotChat()
  const scrollRef = useRef(null)
  const inputRef = useRef(null)

  // Opened from another page (Alerts drawer, Ctrl+K), optionally with a question
  useEffect(
    () =>
      onOpenCopilot(({ question, assetId: focus }) => {
        setOpen(true)
        setAssetId(focus ?? null)
        if (question) send(question, focus ?? null)
      }),
    [send],
  )

  useEffect(() => {
    if (!open) return
    refreshSuggestions()
    inputRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, refreshSuggestions])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  const submit = (e) => {
    e.preventDefault()
    if (!input.trim() || busy) return
    send(input, assetId)
    setInput('')
  }

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#3B82F6] px-5 py-3 text-sm font-semibold text-[#070B14] shadow-[0_0_30px_rgba(34,211,238,0.35)] transition hover:scale-105"
        >
          <SparkIcon /> Ask Copilot
        </button>
      )}

      <div
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] transition-opacity duration-300 ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />

      <aside
        role="dialog"
        aria-label="AI Copilot"
        aria-hidden={!open}
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0B1120]/95 shadow-2xl backdrop-blur-xl transition-transform duration-300 ease-out ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <header className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#22D3EE] to-[#3B82F6] text-[#070B14]">
            <SparkIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-white">PetroSense Copilot</h2>
            <p className="text-xs text-slate-400">Live plant data + SOPs · Gemini</p>
          </div>
          {messages.length > 0 && (
            <button onClick={clear} className="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-white/5 hover:text-white">
              New chat
            </button>
          )}
          <button onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1.5 text-slate-400 hover:bg-white/5 hover:text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {messages.length === 0 && (
            <div className="pt-6">
              <p className="text-sm text-slate-300">
                Ask about live readings, alerts, failure risk or what to do next. Answers cite the plant SOPs.
              </p>
              <p className="mb-2 mt-6 text-xs font-medium uppercase tracking-wider text-slate-500">Suggested</p>
              <div className="space-y-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s, assetId)}
                    className="block w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-sm text-slate-200 transition hover:border-[#22D3EE]/50 hover:bg-[#22D3EE]/5"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#3B82F6]/20 px-3.5 py-2 text-sm text-white">
                  {m.assetId && <span className="mr-1.5 rounded bg-white/10 px-1 font-mono text-[10px]">{m.assetId}</span>}
                  {m.content}
                </div>
              </div>
            ) : (
              <AssistantMessage key={m.id} m={m} />
            ),
          )}
        </div>

        <form onSubmit={submit} className="border-t border-white/10 p-4">
          {assetId && (
            <div className="mb-2 flex items-center gap-2 text-xs text-slate-400">
              Focus:
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-slate-200">{assetId}</span>
              <button type="button" onClick={() => setAssetId(null)} className="hover:text-white">
                clear
              </button>
            </div>
          )}
          <div className="flex items-end gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2 focus-within:border-[#22D3EE]/60">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) submit(e)
              }}
              placeholder="Ask the Copilot…"
              maxLength={1000}
              className="max-h-32 flex-1 resize-none bg-transparent px-1 py-1.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
            {busy ? (
              <button type="button" onClick={stop} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20">
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="rounded-lg bg-[#22D3EE] px-3 py-1.5 text-sm font-semibold text-[#070B14] transition disabled:opacity-30"
              >
                Send
              </button>
            )}
          </div>
          <p className="mt-2 text-[10px] text-slate-500">AI advice – a trained operator makes the final decision.</p>
        </form>
      </aside>
    </>
  )
}
