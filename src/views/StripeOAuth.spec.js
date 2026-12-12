// @vitest-environment node
import { afterEach, beforeEach, it, vi, expect } from 'vitest'
import handler from '../../api/practice-payments.js'
import callback from '../../api/practice-stripe-return.js'
import { requireAuthenticatedUser } from '../../api/_lib/supabase.js'
import {
  exchange,
  oauthConfig,
  readToken,
} from '../../api/_lib/practice-oauth.js'
import manifest from '../../stripe-app/stripe-app.json'
vi.mock('../../api/_lib/supabase.js', () => ({
  requireAuthenticatedUser: vi.fn(),
}))
let user, record, cookie, stripe
function response() {
  return {
    status(n) {
      this.code = n
      return this
    },
    json(data) {
      this.data = data
    },
    setHeader(name, value) {
      if (name === 'Set-Cookie') cookie = value.split(';')[0]
    },
    redirect(n, url) {
      this.location = url
    },
  }
}
async function call(action, params = {}) {
  const res = response()
  await handler(
    { method: 'POST', headers: { cookie }, body: { action, ...params } },
    res,
  )
  return res
}
function grant(state) {
  const res = response()
  callback(
    {
      method: 'GET',
      headers: { cookie },
      query: { state, code: 'ac_example' },
    },
    res,
  )
  return res.location
}
const token = {
  access_token: 'access-value',
  refresh_token: 'refresh-value',
  stripe_user_id: 'acct_example',
  livemode: true,
  scope: 'stripe_apps',
}
beforeEach(() => {
  record = null
  cookie = ''
  user = { id: 'one', created_at: '2026-01-01' }
  vi.stubEnv('VERCEL_ENV', 'production')
  vi.stubEnv(
    'PRACTICE_STRIPE_INSTALL',
    'https://marketplace.stripe.com/oauth/v2/authorize?client_id=example',
  )
  vi.stubEnv('PRACTICE_STRIPE_REDIRECT', manifest.allowed_redirect_uris[0])
  vi.stubEnv('PRACTICE_STRIPE_MASTER', Buffer.alloc(32, 3).toString('base64'))
  vi.stubEnv('PRACTICE_STRIPE_KEY', 'sk_live_fake')
  const db = {
    from(table) {
      this.table = table
      return this
    },
    eq() {
      return this
    },
    in() {
      return this
    },
    select() {
      return this
    },
    maybeSingle() {
      return {
        data: this.table === 'practice_stripe' ? record : { status: 'active' },
      }
    },
    insert(row) {
      if (record) throw Error()
      record = row
      return this
    },
    update(changes) {
      Object.assign(record, changes)
      return this
    },
    delete() {
      record = null
      return this
    },
    single() {
      return { data: record }
    },
  }
  requireAuthenticatedUser.mockResolvedValue({ supabase: db, user })
  stripe = vi.fn(async () => Response.json(token))
  vi.stubGlobal('fetch', stripe)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
it('uses four read permissions and keeps OAuth codes and tokens out of the frontend', async () => {
  expect(manifest.permissions.map((p) => p.permission).sort()).toEqual([
    'balance_read',
    'charge_read',
    'invoice_read',
    'payout_read',
  ])
  const url = new URL((await call('start')).data.url)
  expect(url.searchParams.get('redirect_uri')).toBe(
    'https://helio.works/api/practice-stripe-return',
  )
  expect(grant(url.searchParams.get('state'))).toBe('/settings?stripe=finish')
  expect((await call('finish')).data).toEqual({ connected: true })
  expect(stripe.mock.calls[0][1].body.get('code')).toBe('ac_example')
  expect(JSON.stringify(record)).not.toContain('access-value')
  expect((await call('status')).data).toMatchObject({
    connected: true,
    oauth: true,
    today: false,
  })
  expect((await call('preference', { today: true })).data.today).toBe(true)
  expect((await call('finish')).code).toBe(409)
  expect(stripe).toHaveBeenCalledTimes(1)
  await call('disconnect')
  expect(record).toBeNull()
})
it('rejects mismatched state, changed users and expired grants', async () => {
  vi.useFakeTimers()
  const url = new URL((await call('start')).data.url)
  expect(grant('other')).toBe('/settings?stripe=cancelled')
  grant(url.searchParams.get('state'))
  user.id = 'another'
  expect((await call('finish')).code).toBe(400)
  const next = new URL((await call('start')).data.url)
  grant(next.searchParams.get('state'))
  vi.advanceTimersByTime(601000)
  expect((await call('finish')).code).toBe(400)
  expect(stripe).not.toHaveBeenCalled()
})
it('preserves the manual connection when OAuth becomes available', async () => {
  vi.stubEnv('PRACTICE_STRIPE_INSTALL', '')
  expect((await call('status')).data.ready).toBe(false)
  expect(
    (await call('remember', { restricted: 'rk_live_' + 'x'.repeat(30) })).code,
  ).toBe(200)
  vi.stubEnv(
    'PRACTICE_STRIPE_INSTALL',
    'https://marketplace.stripe.com/oauth/v2/authorize?client_id=example',
  )
  expect((await call('status')).data).toMatchObject({
    ready: true,
    connected: true,
    oauth: false,
  })
  expect((await call('start')).code).toBe(409)
  expect(record.account).toBe('restricted')
})
it('rotates expired tokens and keeps the same account', async () => {
  const saved = {
    oauth: { expires: 0, account: 'acct_example', refresh: 'old' },
  }
  const store = { save: vi.fn() }
  expect(await readToken(oauthConfig(), saved, store)).toBe('access-value')
  expect(saved.oauth.refresh).toBe('refresh-value')
  expect(stripe.mock.calls[0][1].body.get('refresh_token')).toBe('old')
  expect(store.save).toHaveBeenCalledTimes(2)
  expect(await readToken(oauthConfig(), saved, store)).toBe('access-value')
  expect(stripe).toHaveBeenCalledTimes(1)
})
it('rejects token responses for the wrong mode and unsafe install origins', async () => {
  await expect(
    exchange({ ...oauthConfig(), live: false }, {}),
  ).rejects.toThrow()
  vi.stubEnv('PRACTICE_STRIPE_INSTALL', 'https://example.com/?client_id=bad')
  expect(oauthConfig()).toBeNull()
})

it('limits live channel links to designated testers and preserves the channel URL', async () => {
  vi.stubEnv('PRACTICE_STRIPE_KEY', 'rk_live_example')
  vi.stubEnv('PRACTICE_STRIPE_INSTALL', 'https://marketplace.stripe.com/oauth/v2/chnlink_example/authorize?client_id=ca_example&redirect_uri=https://helio.works/api/practice-stripe-return')
  vi.stubEnv('PRACTICE_STRIPE_TESTERS', 'other')
  expect((await call('status')).data.ready).toBe(false)
  expect((await call('start')).code).toBe(403)
  vi.stubEnv('PRACTICE_STRIPE_TESTERS', 'other, one')
  const url = new URL((await call('start')).data.url)
  expect(url.pathname).toBe('/oauth/v2/chnlink_example/authorize')
  expect(url.searchParams.getAll('redirect_uri')).toEqual(manifest.allowed_redirect_uris)
  grant(url.searchParams.get('state'))
  expect((await call('finish')).data.connected).toBe(true)
  vi.stubEnv('PRACTICE_STRIPE_KEY', 'rk_test_example')
  expect(oauthConfig(user.id)).toBeNull()
})
