import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import LiveEngine from '../data/LiveEngine'
import { getJSON, USE_MOCKS } from '../lib/api'
import { saveProfile, useSession } from '../lib/session'

// Every dashboard page sits behind this: no valid sign-in, no page. (Mock mode has no
// accounts, so it stays open.)
export default function RequireSignIn() {
  const token = useSession((s) => s.token)
  const location = useLocation()

  // Ask the server who this is: refreshes the name and role, and the API client signs
  // out when the token is no longer valid.
  useEffect(() => {
    if (token && !USE_MOCKS) getJSON('/api/auth/me').then(saveProfile).catch(() => {})
  }, [token])

  if (!token && !USE_MOCKS) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return (
    <>
      <LiveEngine />
      <Outlet />
    </>
  )
}
