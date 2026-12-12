import { createHmac, randomUUID } from 'node:crypto'

const name = '__Host-helios-stripe'
const cookie = (value, seconds) =>
  name +
  '=' +
  value +
  '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' +
  seconds

export function oauthConfig(userId) {
  const {
    PRACTICE_STRIPE_KEY: key,
    PRACTICE_STRIPE_INSTALL: install,
    PRACTICE_STRIPE_REDIRECT: redirect,
    PRACTICE_STRIPE_MASTER: master,
    VERCEL_ENV,
  } = process.env
  const live = VERCEL_ENV === 'production'
  if (!master || !(live ? /^(rk|sk)_live_/ : /^(rk|sk)_test_/).test(key)) return null
  if (!install || !redirect) return { key, live }
  try {
    const url = new URL(install)
    const callback = new URL(redirect)
    if (
      url.origin !== 'https://marketplace.stripe.com' ||
      url.username ||
      url.password ||
      !url.searchParams.get('client_id') ||
      callback.protocol !== 'https:' ||
      callback.pathname !== '/api/practice-stripe-return' ||
      (live && callback.origin !== 'https://helio.works')
    )
      return null
    if (url.pathname !== '/oauth/v2/authorize') {
      const testers = (process.env.PRACTICE_STRIPE_TESTERS || '').split(',').map(id => id.trim()).filter(Boolean)
      if (!/^\/oauth\/v2\/chnlink_[a-zA-Z0-9]+\/authorize$/.test(url.pathname) ||
          !userId || !testers.includes(userId)) return { key, live }
    }
    return { key, install, redirect, master, live }
  } catch {
    return null
  }
}

function sign(config, payload) {
  return createHmac('sha256', config.master)
    .update('practice-oauth:' + payload)
    .digest('base64url')
}

export function startOAuth(config, userId, res) {
  const url = new URL(config.install)
  const state = randomUUID()
  const expiry = Date.now() + 600000
  const proof = sign(
    config,
    JSON.stringify([userId, state, expiry, config.redirect]),
  )
  res.setHeader('Set-Cookie', cookie([state, expiry, proof].join('.'), 600))
  url.searchParams.set('redirect_uri', config.redirect)
  url.searchParams.set('state', state)
  return url.href
}

function pending(req) {
  return (req.headers.cookie || '')
    .split(/;\s*/)
    .find((part) => part.startsWith(name + '='))
    ?.slice(name.length + 1)
}

export function handleReturn(req, res) {
  const current = pending(req)
  const { state, code } = req.query
  if (
    req.method !== 'GET' ||
    !current ||
    current.split('.').length !== 3 ||
    current.split('.')[0] !== state ||
    typeof code !== 'string' ||
    !/^ac_[\w-]{1,512}$/.test(code)
  )
    return res.redirect(303, '/settings?stripe=cancelled')
  // Keep the single-use grant out of the SPA, telemetry and redirect URL.
  res.setHeader('Set-Cookie', cookie(current + '.' + code, 300))
  return res.redirect(303, '/settings?stripe=finish')
}

export function consumeCode(config, userId, req, res) {
  const [state, raw, proof, code] = (pending(req) || '').split('.')
  res.setHeader('Set-Cookie', cookie('', 0))
  const expiry = Number(raw)
  if (
    !code ||
    !(expiry > Date.now()) ||
    proof !==
      sign(config, JSON.stringify([userId, state, expiry, config.redirect]))
  )
    return null
  return code
}

export async function exchange(config, params) {
  const response = await fetch('https://api.stripe.com/v1/oauth/token', {
    method: 'POST',
    redirect: 'error',
    headers: {
      Authorization:
        'Basic ' + Buffer.from(config.key + ':').toString('base64'),
    },
    body: new URLSearchParams(params),
  })
  if (!response.ok) throw Error()
  const token = await response.json()
  if (
    !token.access_token ||
    !token.refresh_token ||
    !token.stripe_user_id ||
    token.livemode !== config.live ||
    token.scope !== 'stripe_apps'
  )
    throw Error()
  return {
    account: token.stripe_user_id,
    access: token.access_token,
    refresh: token.refresh_token,
    expires: Date.now() + 3300000,
  }
}

export async function readToken(config, saved, store) {
  if (saved.restricted) return saved.restricted
  const oauth = saved.oauth
  if (oauth.expires > Date.now()) return oauth.access
  if (!config || oauth.lock > Date.now()) throw Error()
  // The store compares the old ciphertext before every update. Only one
  // request can claim this rotating refresh token.
  oauth.lock = Date.now() + 60000
  await store.save(saved)
  const fresh = await exchange(config, {
    grant_type: 'refresh_token',
    refresh_token: oauth.refresh,
  })
  if (fresh.account !== oauth.account) throw Error()
  saved.oauth = fresh
  await store.save(saved)
  return fresh.access
}
