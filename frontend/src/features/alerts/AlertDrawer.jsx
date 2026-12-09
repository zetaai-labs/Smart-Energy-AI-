import { useEffect, useState } from 'react'
import { postJSON } from '../../lib/api'
import { copilotUsesMocks, readingsOf, usingMocks } from '../../lib/dataMode'
import { severityOf } from '../../lib/severity'
import { mockExplain } from '../../mocks/copilot'
import AnswerText from '../copilot/AnswerText'
import { openCopilot } from '../copilot/copilotBus'
import { clock, timeAgo } from './timeFormat'

function Field({ label, children }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-200">{children}</dd>
    </div>
  )
}

function Explanation({ alert }) {
  const [state, setState] = useState({ status: 'idle' })

  const load = async (refresh = false) => {
    setState({ status: 'loading' })
    try {
      let data
      if (copilotUsesMocks()) data = await new Promise((r) => setTimeout(() => r(mockExplain(alert)), 700))
      else if (alert.local || usingMocks()) {
        // raised in the browser (simulator / Demo Mode): the backend gets the alert and on-screen values
        data = await postJSON('/api/copilot/explain-alert', {
          id: alert.id, asset_id: alert.asset_id, severity: alert.severity, status: alert.status,
          alert_type: alert.alert_type, title: alert.title, message: alert.message,
          recommended_action: alert.recommended_action, readings: readingsOf(alert.asset_id),
        })
      } else data = await postJSON(`/api/copilot/explain-alert/${alert.id}${refresh ? '?refresh=true' : ''}`)
      setState({ status: 'done', data })
    } catch (err) {
      setState({ status: 'error', message: err.message })
    }
  }

  if (state.status === 'idle') {
    return (
      <button
        onClick={() => load()}
        className="btn btn-primary w-full py-3"
      >
        ✦ Explain with AI
      </button>
    )
  }
  if (state.status === 'loading') {
    return (
      <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-4" aria-label="Loading explanation">
        {[90, 70, 80].map((w) => (
          <div key={w} className="h-3 animate-pulse rounded bg-white/10" style={{ width: `${w}%` }} />
        ))}
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <div className="rounded-xl bg-[#EF4444]/10 p-3 text-sm text-[#FCA5A5]">
        Could not explain this alert: {state.message}{' '}
        <button onClick={() => load()} className="underline">
          Retry
        </button>
      </div>
    )
  }

  const { data } = state
  return (
    <div className="space-y-4 rounded-xl border border-[#22D3EE]/20 bg-[#22D3EE]/[0.04] p-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">AI explanation</span>
        <button onClick={() => load(true)} className="btn btn-secondary btn-sm">
          Regenerate
        </button>
      </div>
      {data.degraded && <p className="text-[11px] text-[#F59E0B]">{data.note || 'AI model unavailable'} – showing SOP-based guidance.</p>}
      <div>
        <h4 className="text-xs font-semibold text-slate-400">Likely cause</h4>
        <div className="mt-1 text-slate-200">
          <AnswerText text={data.cause} sources={data.sources} />
        </div>
      </div>
      <div>
        <h4 className="text-xs font-semibold text-slate-400">Risk</h4>
        <div className="mt-1 text-slate-200">
          <AnswerText text={data.risk} sources={data.sources} />
        </div>
      </div>
      <div>
        <h4 className="text-xs font-semibold text-slate-400">Steps to fix</h4>
        <div className="mt-1 text-slate-200">
          <AnswerText text={data.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')} sources={data.sources} />
        </div>
      </div>
      {data.sources?.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {data.sources.map((s) => (
            <span key={s.ref} title={`${s.title} › ${s.section}`} className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
              <span className="font-mono text-[#22D3EE]">{s.ref}</span> {s.doc_id}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export default function AlertDrawer({ alert, onClose, onAck, onResolve }) {
  const [note, setNote] = useState('')
  const open = Boolean(alert)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const sev = alert ? severityOf(alert.severity) : null

  return (
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-black/40 transition-opacity duration-300 ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />
      <aside
        aria-hidden={!open}
        className={`fixed right-0 top-0 z-30 flex h-full w-full max-w-lg flex-col border-l border-white/10 bg-[#0B1120]/95 backdrop-blur-xl transition-transform duration-300 ease-out ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {alert && (
          <>
            <header className="border-b border-white/10 p-5" style={{ boxShadow: `inset 4px 0 0 ${sev.color}` }}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded px-1.5 py-0.5 font-semibold uppercase" style={{ background: `${sev.color}22`, color: sev.color }}>
                      {sev.label}
                    </span>
                    <span className="font-mono text-slate-300">{alert.asset_id}</span>
                    <span className="text-slate-500">#{alert.id}</span>
                  </div>
                  <h3 className="mt-2 text-lg font-semibold text-white">{alert.title}</h3>
                </div>
                <button onClick={onClose} aria-label="Close" className="btn-icon">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <p className="text-sm text-slate-200">{alert.message}</p>
              {alert.recommended_action && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">Recommended action</p>
                  <p className="mt-1 text-sm text-white">{alert.recommended_action}</p>
                </div>
              )}

              {/* key: reset the explanation when another alert is opened */}
              <Explanation key={alert.id} alert={alert} />

              <button
                onClick={() => openCopilot({ question: `What happened at ${alert.asset_id} and what should we do?`, assetId: alert.asset_id })}
                className="btn btn-secondary w-full py-2.5"
              >
                Ask Copilot about {alert.asset_id} →
              </button>

              <dl className="grid grid-cols-2 gap-4">
                <Field label="Raised">
                  {clock(alert.created_at)} <span className="text-slate-500">({timeAgo(alert.created_at)})</span>
                </Field>
                <Field label="Type">{alert.alert_type?.replaceAll('_', ' ')}</Field>
                <Field label="Status">{alert.status === 'ack' ? 'Acknowledged' : alert.status}</Field>
                <Field label="Email">{alert.email_sent ? 'Sent' : 'Not sent'}</Field>
                {alert.acknowledged_at && (
                  <Field label="Acknowledged">
                    {alert.acknowledged_by} · {clock(alert.acknowledged_at)}
                  </Field>
                )}
                {alert.resolved_at && (
                  <Field label="Resolved">
                    {alert.resolved_by} · {clock(alert.resolved_at)}
                  </Field>
                )}
              </dl>
              {alert.resolution_note && <Field label="Resolution note">{alert.resolution_note}</Field>}
            </div>

            {alert.status !== 'resolved' && (
              <footer className="space-y-3 border-t border-white/10 p-5">
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  placeholder="Resolution note: cause and action taken (saved to the audit log)"
                  className="w-full resize-none rounded-lg border border-white/10 bg-white/[0.04] p-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE]/60 focus:outline-none"
                />
                <div className="flex gap-2">
                  {alert.status === 'open' && (
                    <button onClick={() => onAck(alert.id)} className="btn btn-secondary flex-1 py-2.5">
                      Acknowledge
                    </button>
                  )}
                  <button
                    onClick={() => {
                      onResolve(alert.id, note)
                      setNote('')
                    }}
                    className="btn flex-1 bg-gradient-to-br from-[#34D399] to-[#059669] py-2.5 text-[#022c1c] shadow-[0_6px_22px_-6px_rgba(16,185,129,0.7)]"
                  >
                    Resolve
                  </button>
                </div>
              </footer>
            )}
          </>
        )}
      </aside>
    </>
  )
}
