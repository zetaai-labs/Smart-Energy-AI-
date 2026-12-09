import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, ArrowRight, Bot, LogIn, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import Logo from '../layout/Logo'
import { API_URL } from '../lib/api'
import { usingMocks } from '../lib/dataMode'

const FEATURES = [
  { icon: Activity, title: 'Live monitoring', text: 'Pumps, compressors and pipelines with anomaly detection.' },
  { icon: Wrench, title: 'Predictive maintenance', text: 'Failure risk and remaining useful life per machine.' },
  { icon: Bot, title: 'AI Copilot', text: 'Ask questions and get answers based on plant SOPs.' },
]

function LoginForm({ onDone }) {
  const [email, setEmail] = useState('demo@petrosense.ai')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (usingMocks()) {
      onDone()
      return
    }
    setBusy(true)
    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username: email, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Login failed')
      localStorage.setItem('petrosense_token', data.access_token)
      localStorage.setItem('petrosense_user', data.full_name || data.email)
      toast.success(`Welcome, ${data.full_name || data.email}`)
      onDone()
    } catch (err) {
      toast.error(err.message === 'Failed to fetch' ? 'Backend not reachable' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-3 border-t border-slate-200 pt-6 text-left">
      <label className="block text-sm font-medium text-slate-700">
        Email
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required autoComplete="username"
          className="field mt-1 w-full py-2" />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Password
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required autoComplete="current-password"
          className="field mt-1 w-full py-2" />
      </label>
      <button disabled={busy} className="btn btn-primary w-full">
        <LogIn size={15} /> {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}

export default function Landing() {
  const navigate = useNavigate()
  const [showLogin, setShowLogin] = useState(false)
  const user = localStorage.getItem('petrosense_user')
  const enter = () => navigate('/command-center')

  return (
    <div className="app-bg flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <div>
            <h1 className="text-xl font-semibold text-slate-900">PetroSense AI</h1>
            <p className="text-sm text-slate-500">Smart energy and asset monitoring</p>
          </div>
        </div>

        <ul className="mt-6 space-y-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <Icon size={18} className="mt-0.5 shrink-0 text-blue-600" />
              <div>
                <p className="text-sm font-medium text-slate-900">{title}</p>
                <p className="text-sm text-slate-500">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex gap-2">
          <button onClick={enter} className="btn btn-primary flex-1">
            Open dashboard <ArrowRight size={16} />
          </button>
          {!user && (
            <button onClick={() => setShowLogin((v) => !v)} className="btn btn-secondary">
              Sign in
            </button>
          )}
        </div>
        {user && <p className="mt-3 text-xs text-slate-500">Signed in as {user}</p>}
        {showLogin && <LoginForm onDone={enter} />}
      </div>
    </div>
  )
}
