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
      localStorage.setItem('petrosense_role', data.role || 'operator')
      toast.success(`Welcome, ${data.full_name || data.email}`)
      onDone()
    } catch (err) {
      toast.error(err.message === 'Failed to fetch' ? 'Backend not reachable' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 text-left">
      <label className="block text-sm font-medium text-slate-700">
        Email
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required autoComplete="username"
          className="field mt-1.5 w-full py-2.5" />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Password
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required autoComplete="current-password"
          className="field mt-1.5 w-full py-2.5" />
      </label>
      <button disabled={busy} className="btn btn-primary btn-lg w-full">
        <LogIn size={15} /> {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}

export default function Landing() {
  const navigate = useNavigate()
  const user = localStorage.getItem('petrosense_user')
  const enter = () => navigate('/command-center')

  return (
    <div className="app-bg flex min-h-screen items-center justify-center p-4 md:p-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-[0_30px_80px_-40px_rgba(30,34,57,0.35)] md:grid-cols-2">
        {/* left: product panel */}
        <div className="bg-indigo-500 p-8 text-white md:p-10">
          <div className="flex items-center gap-3">
            <span className="bubble h-11 w-11 bg-white"><Logo size={30} /></span>
            <span className="text-xl font-bold">PetroSense AI</span>
          </div>
          <h1 className="mt-10 text-3xl font-bold leading-tight">Your whole plant,<br />live, in one screen.</h1>
          <p className="mt-3 text-sm text-indigo-100">Smart energy and asset monitoring for oil &amp; gas operations.</p>
          <ul className="mt-8 space-y-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="bubble h-10 w-10 bg-white/15"><Icon size={18} /></span>
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="text-sm text-indigo-100">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-10 grid grid-cols-3 gap-3">
            {[['8', 'assets'], ['< 3 s', 'fault to alert'], ['24/7', 'AI watch']].map(([v, l]) => (
              <div key={l} className="rounded-2xl bg-white/10 p-3 text-center">
                <p className="text-lg font-bold">{v}</p>
                <p className="text-[11px] text-indigo-100">{l}</p>
              </div>
            ))}
          </div>
        </div>

        {/* right: sign in */}
        <div className="flex flex-col justify-center p-8 md:p-12">
          <h2 className="text-2xl font-bold text-slate-900">{user ? `Welcome back, ${user.split(/[\s@]/)[0]}` : 'Welcome'}</h2>
          <p className="mt-1 text-sm text-slate-500">{user ? 'You are signed in.' : 'Sign in to your control room, or continue as a guest.'}</p>
          <div className="mt-8">
            {user ? (
              <button onClick={enter} className="btn btn-primary btn-lg w-full">Open dashboard <ArrowRight size={16} /></button>
            ) : (
              <>
                <LoginForm onDone={enter} />
                <div className="my-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" /></div>
                <button onClick={enter} className="btn btn-secondary btn-lg w-full">Continue as guest <ArrowRight size={16} /></button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
