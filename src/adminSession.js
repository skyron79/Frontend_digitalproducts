const SESSION_KEY = 'digital-products-admin'
const IDLE_TIMEOUT_MS = 30 * 60 * 1000
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'mousemove', 'scroll', 'touchstart']
let activeSession = null
let idleTimeout
let onIdleTimeout

export function getAdminSession() {
  try {
    const storedSession = localStorage.getItem(SESSION_KEY)
    if (!storedSession) return activeSession

    const session = JSON.parse(storedSession)
    if (session.rememberMe) return session

    localStorage.removeItem(SESSION_KEY)
    activeSession = session
    return activeSession
  } catch {
    return null
  }
}

export function setAdminSession(session) {
  if (session.rememberMe) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    activeSession = null
  } else {
    localStorage.removeItem(SESSION_KEY)
    activeSession = session
  }
}

export function clearAdminSession() {
  activeSession = null
  localStorage.removeItem(SESSION_KEY)
  stopAdminInactivityMonitor()
}

export function getAdminHeaders(extraHeaders = {}) {
  const session = getAdminSession()
  return {
    ...extraHeaders,
    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
  }
}

export function stopAdminInactivityMonitor() {
  clearTimeout(idleTimeout)
  if (onIdleTimeout) {
    ACTIVITY_EVENTS.forEach((eventName) =>
      window.removeEventListener(eventName, resetIdleTimeout),
    )
  }
  onIdleTimeout = null
}

function resetIdleTimeout() {
  clearTimeout(idleTimeout)
  idleTimeout = setTimeout(() => {
    const callback = onIdleTimeout
    clearAdminSession()
    callback?.()
  }, IDLE_TIMEOUT_MS)
}

export function startAdminInactivityMonitor(onTimeout) {
  stopAdminInactivityMonitor()

  const session = getAdminSession()
  if (!session || session.rememberMe) return

  onIdleTimeout = onTimeout
  ACTIVITY_EVENTS.forEach((eventName) =>
    window.addEventListener(eventName, resetIdleTimeout, { passive: true }),
  )
  resetIdleTimeout()
}
