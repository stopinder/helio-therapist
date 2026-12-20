// Capture only the callback shape before Supabase consumes the URL.
const key = 'helios.google.return'
export function callbackKind(location) {
  if (!location || !['/', '/sign-in'].includes(location.pathname)) return ''
  const hash = new URLSearchParams(location.hash.slice(1))
  const query = new URLSearchParams(location.search)
  if ([hash, query].some(p => p.get('type') === 'recovery')) return 'recovery'
  if ([hash, query].some(p => p.has('error') || p.has('error_code'))) return 'error'
  return hash.has('access_token') || query.has('code') ? 'return' : ''
}
export const initialCallback = callbackKind(globalThis.location)

export function rememberGoogle(target) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ target, at: Date.now() }))
  } catch { /* URL detection remains available without storage. */ }
}

export function takeGoogle() {
  try {
    const raw = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    if (!raw) return ''
    const { target, at } = JSON.parse(raw)
    if (Date.now() - at > 600000 || !Number.isFinite(at) || at > Date.now()) return ''
    return typeof target === 'string' && /^\/(?![\/\\])/.test(target) ? target : ''
  } catch { return '' }
}
