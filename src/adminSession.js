import { API_BASE_URL } from './api.js'

const SESSION_KEY = 'digital-products-admin'
const SESSION_CHECK_INTERVAL_MS = 30 * 60 * 1000
const SESSION_RETRY_INTERVAL_MS = 60 * 1000
let sessionCheckTimer
let monitorId = 0

export function getAdminSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null')
  } catch {
    return null
  }
}

export function setAdminSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearAdminSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

export function getAdminHeaders(extraHeaders = {}) {
  const session = getAdminSession()
  return {
    ...extraHeaders,
    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
  }
}

export function stopAdminSessionMonitor() {
  monitorId += 1
  clearTimeout(sessionCheckTimer)
}

export function startAdminSessionMonitor(onExpired) {
  stopAdminSessionMonitor()
  const activeMonitorId = monitorId
  const session = getAdminSession()

  if (!session) return

  const loggedInAt = Date.parse(session.loggedInAt)
  const initialDelay = Number.isFinite(loggedInAt)
    ? Math.max(0, loggedInAt + SESSION_CHECK_INTERVAL_MS - Date.now())
    : SESSION_CHECK_INTERVAL_MS

  async function checkSession() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/admin`, {
        credentials: 'include',
        headers: getAdminHeaders({ Accept: 'application/json' }),
      })

      if (activeMonitorId !== monitorId) return

      if (response.status === 401 || response.status === 403) {
        clearAdminSession()
        onExpired()
        return
      }

      if (!response.ok) {
        throw new Error(`Sessioncontrole mislukt (HTTP ${response.status}).`)
      }

      sessionCheckTimer = setTimeout(checkSession, SESSION_CHECK_INTERVAL_MS)
    } catch (error) {
      if (activeMonitorId !== monitorId) return
      console.error('Admin session check failed; retrying in one minute.', error)
      sessionCheckTimer = setTimeout(checkSession, SESSION_RETRY_INTERVAL_MS)
    }
  }

  sessionCheckTimer = setTimeout(checkSession, initialDelay)
}
