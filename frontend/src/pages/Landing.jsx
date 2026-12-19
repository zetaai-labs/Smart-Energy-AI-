import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, ArrowRight, Bot, LogIn, UserPlus, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import Logo from '../layout/Logo'
import { API_URL, getJSON, USE_MOCKS } from '../lib/api'
import { getToken, getUser, saveSession } from '../lib/session'

const FEATURES = [
  { icon: Activity, title: 'Live monitoring', text: 'Pumps, compressors and pipelines with anomaly detection.' },
  { icon: Wrench, title: 'Predictive maintenance', text: 'Failure risk and remaining useful life per machine.' },
  { icon: Bot, title: 'AI Copilot', text: 'Ask questions and get answers based on plant SOPs.' },
]

// FastAPI sends `detail` as text, or as a list of field errors (422)
function errorText(data, fallback) {
  if (typeof data.detail === 'string') return data.detail
  return data.detail?.[0]?.msg?.replace(/^Value error, /, '') || fallback
}

async function authRequest(path, options) {
  let res
  try {
    res = await fetch(`${API_URL}/api/auth/${path}`, { method: 'POST', ...options })
  } catch {
    throw new Error('Backend not reachable. You can continue as a guest.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(errorText(data, res.status >= 500 ? 'Backend not reachable. You can continue as a guest.' : 'Something went wrong'))
  return data
}

const signIn = ({ email, password }) => authRequest('login', { body: new URLSearchParams({ username: email, password }) })
const signUp = ({ name, email, password }) =>
  authRequest('register', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: name, email, password }),
  })

function Field({ label, ...props }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input required className="field mt-1.5 w-full py-2.5" {...props} />
    </label>
  )
}

function AuthForm({ onDone }) {
  const [mode, setMode] = useState('signin')
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const creating = mode === 'signup'
  const bind = (key) => ({ name: key, value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  const switchTo = (next) => {
    setMode(next)
    setError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (USE_MOCKS) {
      onDone()
      return
    }
    if (creating && form.password !== form.confirm) {
      setError('The two passwords do not match')
      return
    }
    setError('')
    setBusy(true)
    try {
      const data = await (creating ? signUp(form) : signIn(form))
      saveSession(data)
      toast.success(`Welcome, ${data.full_name || data.email}`)
      onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mb-6 flex rounded-full bg-slate-100 p-1">
        {[['signin', 'Sign in'], ['signup', 'Create account']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => switchTo(id)} aria-pressed={mode === id}
            className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold ${mode === id ? 'bg-indigo-500 text-white' : 'text-slate-500 hover:text-slate-900'}`}>
            {label}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-4 text-left">
        {creating && <Field label="Full name" type="text" minLength={2} maxLength={120} autoComplete="name" {...bind('name')} />}
        <Field label="Email" type="email" maxLength={180} autoComplete="username" {...bind('email')} />
        <Field label={creating ? 'Password (at least 8 characters)' : 'Password'} type="password" minLength={creating ? 8 : undefined} maxLength={128}
          autoComplete={creating ? 'new-password' : 'current-password'} {...bind('password')} />
        {creating && <Field label="Confirm password" type="password" autoComplete="new-password" {...bind('confirm')} />}
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</p>}
        <button disabled={busy} className="btn btn-primary btn-lg w-full">
          {creating ? <UserPlus size={15} /> : <LogIn size={15} />} {busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </>
  )
}

export default function Landing() {
  const navigate = useNavigate()
  const [user, setUser] = useState(getUser)
  const enter = () => navigate('/command-center')

  // An expired session is cleared by the API client: then show the form again
  useEffect(() => {
    if (getToken()) getJSON('/api/auth/me').catch(() => setUser(getUser()))
  }, [])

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
          <p className="mt-1 text-sm text-slate-500">{user ? 'You are signed in.' : 'Sign in to manage alerts and run demos, or look around as a guest.'}</p>
          <div className="mt-8">
            {user ? (
              <button onClick={enter} className="btn btn-primary btn-lg w-full">Open dashboard <ArrowRight size={16} /></button>
            ) : (
              <>
                <AuthForm onDone={enter} />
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
