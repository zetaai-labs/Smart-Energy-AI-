import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react'
import { toast } from 'sonner'
import AuthScene, { AroundCard } from '../features/auth/AuthScene'
import TermsDialog from '../features/auth/TermsDialog'
import { logIn, signUp } from '../features/auth/authApi'
import { USE_MOCKS } from '../lib/api'
import { saveSession, useSession } from '../lib/session'

function Avatar() {
  return (
    <svg viewBox="0 0 100 100" className="absolute left-1/2 top-0 h-24 w-24 -translate-x-1/2 -translate-y-1/2 drop-shadow-lg" aria-hidden>
      <defs>
        <linearGradient id="av-bg" x1="0" x2="1" y1="0.2" y2="0.8">
          <stop stopColor="#2F7BEF" /><stop offset="0.55" stopColor="#9A6BE8" /><stop offset="1" stopColor="#F2708F" />
        </linearGradient>
        <clipPath id="av-clip"><circle cx="50" cy="50" r="42" /></clipPath>
      </defs>
      <circle cx="50" cy="50" r="50" fill="#fff" />
      <circle cx="50" cy="50" r="42" fill="url(#av-bg)" />
      <g clipPath="url(#av-clip)" fill="#fff"><circle cx="50" cy="41" r="15" /><ellipse cx="50" cy="80" rx="27" ry="20" /></g>
    </svg>
  )
}

function Input({ icon: Icon, label, children, ...props }) {
  return (
    <div className="relative">
      <Icon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#3B7BEA]" strokeWidth={2.2} fill="#3B7BEA40" aria-hidden />
      <input required aria-label={label} placeholder={label} {...props}
        className="w-full rounded-xl border border-[#D3DEF3] bg-white/90 py-3 pl-11 pr-11 text-[15px] text-[#1B2A5B] shadow-[0_2px_6px_-3px_rgba(47,111,224,0.35)] outline-none placeholder:text-slate-500 focus:border-[#3B7BEA] focus:ring-3 focus:ring-[#3B7BEA]/20" />
      {children}
    </div>
  )
}

function PasswordInput(props) {
  const [visible, setVisible] = useState(false)
  return (
    <Input icon={Lock} type={visible ? 'text' : 'password'} maxLength={128} {...props}>
      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#7C97CF] hover:text-[#2F6FE0]">
        {visible ? <Eye size={18} /> : <EyeOff size={18} />}
      </button>
    </Input>
  )
}

function AuthPage({ title, subtitle, children }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 pb-10 pt-20">
      <AuthScene />
      <main className="relative w-full max-w-[440px]">
        <div className="relative rounded-[32px] border-2 border-white bg-white/75 px-6 pb-8 pt-16 shadow-[0_30px_70px_-30px_rgba(38,84,170,0.55)] backdrop-blur-md sm:px-10">
          <Avatar />
          <p className="text-center text-xs font-semibold uppercase tracking-[0.18em] text-[#3B7BEA]">PetroSense AI</p>
          <h1 className="mt-1 text-center text-[28px] font-bold tracking-tight text-[#1B2A5B]">{title}</h1>
          <p className="mb-6 text-center text-[15px] text-slate-500">{subtitle}</p>
          {children}
        </div>
        <AroundCard />
      </main>
    </div>
  )
}

const ErrorText = ({ children }) =>
  children ? <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{children}</p> : null

function SubmitButton({ busy, children }) {
  return (
    <button disabled={busy} className="w-full cursor-pointer rounded-xl bg-linear-to-r from-[#2459D3] to-[#4E97F8] py-3 text-lg font-semibold text-white shadow-[0_12px_22px_-12px_rgba(36,89,211,0.9)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2459D3] disabled:opacity-60">
      {busy ? 'Please wait…' : children}
    </button>
  )
}

const linkClass = 'font-bold text-[#1F3F94] hover:underline'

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
        <p className="text-xs text-slate-500">Use at least 8 characters for your password.</p>
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <input id="terms" type="checkbox" required checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })}
            className="h-4.5 w-4.5 accent-[#2F6FE0]" />
          <span>
            <label htmlFor="terms">I agree to the </label>
            <button type="button" onClick={() => setShowTerms(true)} className={`cursor-pointer ${linkClass}`}>Terms &amp; Conditions</button>
          </span>
        </div>
        <ErrorText>{error}</ErrorText>
        <SubmitButton busy={busy}>Sign Up</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-slate-600">Already have an account? <Link to="/login" className={linkClass}>Log In</Link></p>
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
      <p className="mt-5 text-center text-sm text-slate-600">New here? <Link to="/signup" className={linkClass}>Create an account</Link></p>
    </AuthPage>
  )
}
