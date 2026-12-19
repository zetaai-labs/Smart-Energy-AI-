// Small fetch client shared by Copilot + Alerts. Shivanshu's TanStack Query layer can wrap
// these functions later without changing them.
//
// VITE_API_URL  : backend origin in production, e.g. https://petrosense-api.onrender.com
//                 (empty in dev: requests go through the Vite proxy)
// VITE_USE_MOCKS: "true" -> use src/mocks instead of the backend (mock-first rule)

import { clearSession, getToken } from './session'

export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function request(path, options = {}) {
  const token = getToken()
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  if (response.status === 401) {
    // Only clear the token that was refused, not one from a newer sign-in
    if (token && token === getToken()) clearSession()
    throw new ApiError(401, token ? 'Your session has ended. Please sign in again.' : 'Please sign in to do this.')
  }
  if (!response.ok) {
    let detail = response.statusText
    try {
      detail = (await response.json()).detail ?? detail
    } catch {
      /* body was not JSON */
    }
    throw new ApiError(response.status, typeof detail === 'string' ? detail : JSON.stringify(detail))
  }
  return response
}

export async function getJSON(path) {
  return (await request(path)).json()
}

export async function postJSON(path, body) {
  return (await request(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined })).json()
}

// POST that answers with Server-Sent Events (text/event-stream). Calls onEvent(obj) for
// every `data:` line. Abort with the AbortSignal.
export async function postSSE(path, body, onEvent, signal) {
  const response = await request(path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { Accept: 'text/event-stream' },
    signal,
  })
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let end
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      for (const line of block.split('\n')) {
        if (line.startsWith('data: ')) onEvent(JSON.parse(line.slice(6)))
      }
    }
  }
}

// SQLite returns times without a zone; all backend times are UTC.
export function parseTime(value) {
  if (!value) return null
  const text = String(value)
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text}Z`)
}
