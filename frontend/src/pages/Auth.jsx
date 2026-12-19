import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react'
import { toast } from 'sonner'
import PlantBackground from '../features/auth/PlantBackground'
import TermsDialog from '../features/auth/TermsDialog'
import { logIn, signUp } from '../features/auth/authApi'
import Logo from '../layout/Logo'
import { USE_MOCKS } from '../lib/api'
import { saveSession, useSession } from '../lib/session'

function Input({ icon: Icon, label, children, ...props }) {
  return (
    <div className="relative">
      <Icon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-amber-400" aria-hidden />
      <input required aria-label={label} placeholder={label} {...props}
        className="auth-input w-full rounded-lg border border-white/20 bg-[#0B1220]/60 py-3 pl-11 pr-11 text-[15px] text-white outline-none placeholder:text-slate-300 focus:border-amber-400 focus:ring-3 focus:ring-amber-400/25" />
      {children}
    </div>
  )
}

function PasswordInput(props) {
  const [visible, setVisible] = useState(false)
  return (
    <Input icon={Lock} type={visible ? 'text' : 'password'} maxLength={128} {...props}>
      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-300 hover:text-white">
        {visible ? <Eye size={18} /> : <EyeOff size={18} />}
      </button>
    </Input>
  )
}

function AuthPage({ title, subtitle, children }) {
  return (
    <div className="relative min-h-screen">
      <PlantBackground />
      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col items-center justify-center gap-12 px-4 py-8 lg:flex-row lg:items-stretch lg:justify-between lg:px-12 lg:py-12">
        <div className="hidden max-w-lg flex-col justify-between text-white lg:flex">
          <div className="flex items-center gap-3">
            <Logo size={40} />
            <span className="text-xl font-bold tracking-tight">PetroSense AI</span>
          </div>
          <div>
            <span className="block h-1 w-14 rounded-full bg-amber-400" />
            <p className="mt-5 text-4xl font-bold leading-tight tracking-tight">Your whole plant,<br />live, in one screen.</p>
            <p className="mt-3 text-base text-slate-200">Live monitoring, early leak warnings and maintenance predictions for oil &amp; gas operations.</p>
          </div>
        </div>

        <main className="my-auto w-full max-w-[430px] rounded-2xl border border-white/15 border-t-amber-400/90 bg-[#0F1829]/75 px-6 py-8 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-md sm:px-9">
          <div className="mb-6 flex items-center gap-2.5 text-white lg:hidden">
            <Logo size={32} />
            <span className="text-lg font-bold tracking-tight">PetroSense AI</span>
          </div>
          <h1 className="text-[28px] font-bold tracking-tight text-white">{title}</h1>
          <p className="mb-6 mt-1 text-[15px] text-slate-300">{subtitle}</p>
          {children}
        </main>
      </div>
    </div>
  )
}

const ErrorText = ({ children }) =>
  children ? <p role="alert" className="rounded-lg border border-rose-400/40 bg-rose-950/70 px-3 py-2 text-sm text-rose-100">{children}</p> : null

function SubmitButton({ busy, children }) {
  return (
    <button disabled={busy} className="w-full cursor-pointer rounded-lg bg-amber-400 py-3 text-base font-bold text-[#0F1829] hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:opacity-60">
      {busy ? 'Please wait…' : children}
    </button>
  )
}

const linkClass = 'font-semibold text-amber-300 hover:underline'

// Runs an async form action and keeps its error text and busy state
function useSubmit(action) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return { error, busy, onSubmit }
}

export function SignUp() {
  const navigate = useNavigate()
  const token = useSession((s) => s.token)
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', terms: false })
  const [showTerms, setShowTerms] = useState(false)
  const bind = (key) => ({ name: key, value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  const { error, busy, onSubmit } = useSubmit(async () => {
    if (form.password !== form.confirm) throw new Error('The two passwords do not match')
    const user = await signUp(form)
    toast.success('Account created. Please log in.')
    navigate('/login', { state: { email: user.email } })
  })

  if (token || USE_MOCKS) return <Navigate to="/command-center" replace />
  return (
    <AuthPage title="Create Your Account" subtitle="Sign up to get started">
      <form onSubmit={onSubmit} className="space-y-3.5">
        <Input icon={User} label="Full Name" type="text" minLength={2} maxLength={120} autoComplete="name" {...bind('name')} />
        <Input icon={Mail} label="Email Address" type="email" maxLength={180} autoComplete="email" {...bind('email')} />
        <PasswordInput label="Create Password" minLength={8} title="At least 8 characters" autoComplete="new-password" {...bind('password')} />
        <PasswordInput label="Confirm Password" autoComplete="new-password" {...bind('confirm')} />
        <p className="text-xs text-slate-300">Use at least 8 characters for your password.</p>
        <div className="flex items-center gap-2.5 text-sm text-slate-200">
          <input id="terms" type="checkbox" required checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })}
            className="h-4.5 w-4.5 accent-amber-400" />
          <span>
            <label htmlFor="terms">I agree to the </label>
            <button type="button" onClick={() => setShowTerms(true)} className={`cursor-pointer ${linkClass}`}>Terms &amp; Conditions</button>
          </span>
        </div>
        <ErrorText>{error}</ErrorText>
        <SubmitButton busy={busy}>Sign Up</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-slate-200">Already have an account? <Link to="/login" className={linkClass}>Log In</Link></p>
      {showTerms && (
        <TermsDialog onClose={() => setShowTerms(false)} onAgree={() => { setForm({ ...form, terms: true }); setShowTerms(false) }} />
      )}
    </AuthPage>
  )
}

export function LogIn() {
  const { state } = useLocation()
  const token = useSession((s) => s.token)
  const [form, setForm] = useState({ email: state?.email ?? '', password: '' })
  const bind = (key) => ({ name: key, value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  // Saving the session makes `token` appear, and the line below opens the dashboard
  const { error, busy, onSubmit } = useSubmit(async () => {
    const data = await logIn(form)
    saveSession(data)
    toast.success(`Welcome, ${data.full_name}`)
  })

  if (token || USE_MOCKS) return <Navigate to={state?.from ?? '/command-center'} replace />
  return (
    <AuthPage title="Welcome Back" subtitle="Log in to open your plant dashboard">
      <form onSubmit={onSubmit} className="space-y-3.5">
        <Input icon={Mail} label="Email Address" type="email" maxLength={180} autoComplete="username" {...bind('email')} />
        <PasswordInput label="Password" autoComplete="current-password" autoFocus={Boolean(state?.email)} {...bind('password')} />
        <ErrorText>{error}</ErrorText>
        <SubmitButton busy={busy}>Log In</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-slate-200">New here? <Link to="/signup" className={linkClass}>Create an account</Link></p>
    </AuthPage>
  )
}
