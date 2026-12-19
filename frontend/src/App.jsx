import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './layout/AppLayout'
import RequireSignIn from './layout/RequireSignIn'

// Every page is its own chunk (code-splitting).
const LogIn = lazy(() => import('./pages/Auth').then((m) => ({ default: m.LogIn })))
const SignUp = lazy(() => import('./pages/Auth').then((m) => ({ default: m.SignUp })))
const CommandCenter = lazy(() => import('./pages/CommandCenter'))
const DigitalTwin = lazy(() => import('./pages/DigitalTwin'))
const LiveSensors = lazy(() => import('./pages/LiveSensors'))
const AnomalyCenter = lazy(() => import('./pages/AnomalyCenter'))
const PipelineFlow = lazy(() => import('./pages/PipelineFlow'))
const Maintenance = lazy(() => import('./pages/Maintenance'))
const Energy = lazy(() => import('./pages/Energy'))
const Analytics = lazy(() => import('./pages/Analytics'))
const AlertsCenter = lazy(() => import('./features/alerts/AlertsCenter'))
const NotFound = lazy(() => import('./pages/NotFound'))

export default function App() {
  return (
    <Suspense fallback={<div className="app-bg min-h-screen" />}>
      <Routes>
        <Route path="/login" element={<LogIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route element={<RequireSignIn />}>
          <Route path="/" element={<Navigate to="/command-center" replace />} />
          <Route element={<AppLayout />}>
            <Route path="/command-center" element={<CommandCenter />} />
            <Route path="/twin" element={<DigitalTwin />} />
            <Route path="/sensors" element={<LiveSensors />} />
            <Route path="/anomalies" element={<AnomalyCenter />} />
            <Route path="/pipeline" element={<PipelineFlow />} />
            <Route path="/maintenance" element={<Maintenance />} />
            <Route path="/energy" element={<Energy />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/alerts" element={<AlertsCenter />} />
            <Route path="/dashboard" element={<Navigate to="/command-center" replace />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
