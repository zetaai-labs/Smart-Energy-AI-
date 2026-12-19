import { create } from 'zustand'

// The signed-in user, kept in localStorage so a page refresh stays signed in. It is a store,
// so the name and the Sign out button update the moment somebody signs in or out.
const KEYS = { token: 'petrosense_token', user: 'petrosense_user', role: 'petrosense_role' }

const read = () => {
  const token = localStorage.getItem(KEYS.token)
  return { token, user: token && localStorage.getItem(KEYS.user), role: token && localStorage.getItem(KEYS.role) }
}

export const useSession = create(read)

export const getToken = () => useSession.getState().token
export const getUser = () => useSession.getState().user

export function saveSession(data) {
  localStorage.setItem(KEYS.token, data.access_token)
  saveProfile(data)
}

export function saveProfile(data) {
  localStorage.setItem(KEYS.user, data.full_name || data.email)
  localStorage.setItem(KEYS.role, data.role || 'operator')
  useSession.setState(read())
}

export function clearSession() {
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key))
  useSession.setState(read())
}

// Signed in or out in another browser tab
window.addEventListener('storage', (e) => {
  if (e.key === null || Object.values(KEYS).includes(e.key)) useSession.setState(read())
})
