// @vitest-environment node
import { it, expect, vi } from 'vitest'
import handler from '../../api/practice-payments.js'
import { requireAuthenticatedUser } from '../../api/_lib/supabase.js'
vi.mock('../../api/_lib/supabase.js', () => ({
  requireAuthenticatedUser: vi.fn(),
}))
it('checks read access, encrypts per user, remembers summary preference and disconnects', async () => {
  const db = {
    from: () => db,
    select: () => db,
    eq: () => db,
    maybeSingle: async () => ({ data: { status: 'active' } }),
  }
  const user = { id: 'a', created_at: '2026-12-01' }
  requireAuthenticatedUser.mockResolvedValue({ supabase: db, user })
  const key = 'rk_live_' + 'x'.repeat(30)
  const rows = new Map()
  const call = async (action, body = {}) => {
    let result
    const res = {
      setHeader() {},
      status(s) {
        this.s = s
        return this
      },
      json(x) {
        result = x
      },
    }
    await handler({ method: 'POST', body: { action, ...body } }, res)
    expect(res.s, JSON.stringify(result)).toBe(200)
    expect(JSON.stringify(result)).not.toContain(key)
    return result
  }
  vi.stubEnv('VERCEL_ENV', 'preview')
  vi.stubEnv('VERCEL_GIT_COMMIT_REF', 'feature/stripe-payments-preview')
  vi.stubEnv('STRIPE_PREVIEW_MASTER', Buffer.alloc(32, 3).toString('base64'))
  vi.stubEnv('STRIPE_PREVIEW_PUBLISHABLE', 'sb_publishable_fake')
  vi.stubGlobal('fetch', async (url, init) => {
    if (String(url).startsWith('https://api.stripe.com/')) {
      expect(init.headers.Authorization).toBe('Bearer ' + key)
      return Response.json({ data: [] })
    }
    const owner = new Headers(init.headers).get('x-practice-owner')
    if (!owner) throw Error()
    if (['POST', 'PATCH'].includes(init.method)) {
      expect(init.body).not.toContain(key)
      rows.set(owner, JSON.parse(init.body))
    }
    const row = rows.get(owner)
    if (init.method === 'DELETE') rows.delete(owner)
    return Response.json(init.method === 'GET' ? (row ? [row] : []) : row)
  })
  try {
    await call('remember', { restricted: key })
    expect((await call('status')).connected).toBe(true)
    expect((await call('status')).today).toBe(false)
    await call('preference', { today: true })
    expect((await call('summary')).totals).toEqual({})
    user.id = 'b'
    expect((await call('status')).connected).toBe(false)
    user.id = 'a'
    await call('disconnect')
    expect(rows.size).toBe(0)
  } finally {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  }
})

it('binds production ciphertext to one therapist and removes it on disconnect', async () => {
  const { practiceStore } = await import('../../api/_lib/practice-stripe-store.js')
  vi.stubEnv('PRACTICE_STRIPE_MASTER', Buffer.alloc(32, 4).toString('base64'))
  let row
  const db = {
    from(name) { expect(name).toBe('practice_stripe'); return this },
    select() { return this },
    eq() { return this },
    in() { return this },
    insert(data) { row = data; return this },
    update(data) { Object.assign(row, data); return this },
    delete() { row = null; return this },
    single() { return { data: row } },
    maybeSingle() { return { data: row } },
  }
  try {
    const store = practiceStore(db, 'a')
    const restricted = 'rk_live_' + 'x'.repeat(30)
    await store.save({ restricted, today: false })
    expect(row.user_id).toBe('a')
    expect(row.credentials).not.toContain(restricted)
    expect(await store.load()).toEqual({ restricted, today: false })
    await expect(practiceStore(db, 'b').load()).rejects.toThrow()
    await store.save({ restricted, today: true })
    expect((await store.load()).today).toBe(true)
    await store.remove()
    expect(await store.load()).toBeNull()
  } finally { vi.unstubAllEnvs() }
})
