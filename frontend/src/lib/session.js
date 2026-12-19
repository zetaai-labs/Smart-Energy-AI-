// The signed-in user, kept in localStorage so a page refresh stays signed in.
const KEYS = { token: 'petrosense_token', user: 'petrosense_user', role: 'petrosense_role' }

export const getToken = () => localStorage.getItem(KEYS.token)
export const getUser = () => localStorage.getItem(KEYS.user)
export const getRole = () => localStorage.getItem(KEYS.role) || (getUser() ? 'operator' : 'guest')

export function saveSession(data) {
  localStorage.setItem(KEYS.token, data.access_token)
  localStorage.setItem(KEYS.user, data.full_name || data.email)
  localStorage.setItem(KEYS.role, data.role || 'operator')
}

export function clearSession() {
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key))
}
