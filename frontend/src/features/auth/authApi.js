import { API_URL } from '../../lib/api'

const OFFLINE = 'The server is not reachable. Please try again in a moment.'

// FastAPI sends `detail` as text, or as a list of field errors (422)
function errorText(data, fallback) {
  if (typeof data.detail === 'string') return data.detail
  return data.detail?.[0]?.msg?.replace(/^Value error, /, '') || fallback
}

async function post(path, options) {
  let res
  try {
    res = await fetch(`${API_URL}/api/auth/${path}`, { method: 'POST', ...options })
  } catch {
    throw new Error(OFFLINE)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(errorText(data, res.status >= 500 ? OFFLINE : 'Something went wrong'))
  return data
}

export const logIn = ({ email, password }) =>
  post('login', { body: new URLSearchParams({ username: email, password }) })

export const signUp = ({ name, email, password, terms }) =>
  post('register', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: name, email, password, accept_terms: terms }),
  })
