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
          className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
        >
          <span className="font-mono text-[#6366F1]">{s.ref}</span>
          <span className="font-medium">{s.doc_id}</span>
          <span className="truncate text-slate-600">{s.section}</span>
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
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
        <SparkIcon />
      </div>
      <div className="min-w-0 flex-1 text-sm leading-relaxed text-slate-800">
        {uniqueTools.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {uniqueTools.map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                {TOOL_LABELS[t] ?? t}
              </span>
            ))}
          </div>
        )}
        {waiting && (
          <p className="py-1 text-sm text-slate-500" aria-label="Copilot is thinking">Thinking…</p>
        )}
        {m.content && <AnswerText text={m.content} sources={m.sources} />}
        {m.degraded && (
          <p className="mt-2 text-[11px] text-[#F59F00]">Answered without the AI model – live data and SOP text only.</p>
        )}
        {m.error && <p className="mt-2 rounded-md bg-red-50 px-2 py-1 text-xs text-red-700">{m.error}</p>}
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
          className="btn btn-primary fixed bottom-6 right-6 z-40 shadow-sm"
        >
          <SparkIcon /> Ask Copilot
        </button>
      )}

      <div
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-40 bg-slate-900/30 ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />

      <aside
        role="dialog"
        aria-label="AI Copilot"
        aria-hidden={!open}
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <SparkIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-slate-900">PetroSense Copilot</h2>
            <p className="text-xs text-slate-600">Live plant data + SOPs · Gemini</p>
          </div>
          {messages.length > 0 && (
            <button onClick={clear} className="btn btn-secondary btn-sm">
              New chat
            </button>
          )}
          <button onClick={() => setOpen(false)} aria-label="Close" className="btn-icon">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {messages.length === 0 && (
            <div className="pt-6">
              <p className="text-sm text-slate-700">
                Ask about live readings, alerts, failure risk or what to do next. Answers cite the plant SOPs.
              </p>
              <p className="mb-2 mt-6 text-xs font-medium uppercase tracking-wider text-slate-500">Suggested</p>
              <div className="space-y-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s, assetId)}
                    className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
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
                <div className="max-w-[85%] rounded-lg bg-indigo-600 px-3.5 py-2 text-sm text-white">
                  {m.assetId && <span className="mr-1.5 rounded bg-white/20 px-1 font-mono text-[10px]">{m.assetId}</span>}
                  {m.content}
                </div>
              </div>
            ) : (
              <AssistantMessage key={m.id} m={m} />
            ),
          )}
        </div>

        <form onSubmit={submit} className="border-t border-slate-200 p-4">
          {assetId && (
            <div className="mb-2 flex items-center gap-2 text-xs text-slate-600">
              Focus:
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">{assetId}</span>
              <button type="button" onClick={() => setAssetId(null)} className="hover:text-slate-900">
                clear
              </button>
            </div>
          )}
          <div className="flex items-end gap-2 rounded-lg border border-slate-300 bg-white p-2 focus-within:border-indigo-500">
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
              className="max-h-32 flex-1 resize-none bg-transparent px-1 py-1.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
            />
            {busy ? (
              <button type="button" onClick={stop} className="btn btn-secondary">
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="btn btn-primary"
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
