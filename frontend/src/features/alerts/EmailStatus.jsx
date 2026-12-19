import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import { toast } from 'sonner'
import { getJSON, postJSON } from '../../lib/api'
import { useUsingMocks } from '../../lib/dataMode'
import { useSession } from '../../lib/session'

// Shows if alert emails are on, and lets a manager send a test email.
export default function EmailStatus() {
  const mocks = useUsingMocks()
  const role = useSession((s) => s.role)
  const [busy, setBusy] = useState(false)
  const { data } = useQuery({ queryKey: ['email-status'], queryFn: () => getJSON('/api/alerts/email'), enabled: !mocks, retry: false })
  if (mocks || !data) return null

  const sendTest = async () => {
    setBusy(true)
    try {
      const { recipients } = await postJSON('/api/alerts/email/test')
      toast.success(`Test email sent to ${recipients} recipient${recipients === 1 ? '' : 's'}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <span className="chip" title={data.enabled ? 'High and critical alerts are emailed' : `Missing on the server: ${data.missing.join(', ')}`}>
        <Mail size={14} className={data.enabled ? 'text-emerald-600' : 'text-slate-400'} />
        {data.enabled ? 'Email alerts on' : 'Email alerts off'}
      </span>
      {data.enabled && role === 'manager' && (
        <button onClick={sendTest} disabled={busy} className="btn btn-secondary">{busy ? 'Sending…' : 'Send test email'}</button>
      )}
    </>
  )
}
