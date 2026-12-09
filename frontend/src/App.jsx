import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import LiveEngine from './data/LiveEngine'
import AppLayout from './layout/AppLayout'

// Every page is its own chunk (code-splitting); the 3D twin pulls three.js only when opened.
const Landing = lazy(() => import('./pages/Landing'))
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
    <>
      <LiveEngine />
      <Routes>
        <Route path="/" element={<Suspense fallback={<div className="app-bg min-h-screen" />}><Landing /></Suspense>} />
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
      </Routes>
    </>
  )
}
