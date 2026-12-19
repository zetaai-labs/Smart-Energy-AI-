import { useEffect } from 'react'

const TERMS = [
  ['What this is', 'PetroSense AI is a monitoring and advice tool built as a demonstration. The plant data shown is simulated.'],
  ['Advice, not control', 'Alerts, predictions and Copilot answers support your decision. A trained operator always decides what to do on the plant.'],
  ['What we store', 'Your full name, email address, an encrypted (hashed) password, your role, and when you signed up and accepted these terms.'],
  ['Activity log', 'Signing in, acknowledging or resolving alerts and using Demo Mode are recorded with your name and the time. Managers can see this log.'],
  ['Your account', 'Use your own account, keep your password private and sign out on shared computers.'],
]

export default function TermsDialog({ onClose, onAgree }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="terms-title" onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl md:p-8">
        <h2 id="terms-title" className="text-xl font-bold text-slate-900">Terms &amp; Conditions</h2>
        <dl className="mt-4 space-y-3">
          {TERMS.map(([title, text]) => (
            <div key={title}>
              <dt className="text-sm font-semibold text-slate-900">{title}</dt>
              <dd className="text-sm text-slate-600">{text}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary">Close</button>
          <button type="button" autoFocus onClick={onAgree} className="btn bg-amber-400 text-slate-900 hover:bg-amber-300">I agree</button>
        </div>
      </div>
    </div>
  )
}
