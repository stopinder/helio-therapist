import { practiceStore } from './_lib/practice-stripe-store.js'
import { previewStore } from './_lib/stripe-preview.js'
import { randomUUID } from 'node:crypto'
import { requireAuthenticatedUser } from './_lib/supabase.js'
import { resolvePlanEntitlements } from './_lib/plan-entitlements.js'
import {
  encryptIntegrationToken as seal,
  decryptIntegrationToken as open,
} from './_lib/token-crypto.js'

async function read(query) {
  const { data, error } = await query
  if (error) throw error
  return data
}

async function exchange(params) {
  const response = await fetch('https://api.stripe.com/v1/oauth/token', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.PRACTICE_STRIPE_KEY },
    body: new URLSearchParams(params),
  })
  const token = await response.json()
  if (
    !response.ok ||
    !token.access_token ||
    !token.refresh_token ||
    !token.stripe_user_id ||
    (token.livemode && process.env.VERCEL_ENV !== 'production')
  )
    throw Error()
  return {
    account: token.stripe_user_id,
    credentials: seal(JSON.stringify(token)),
    expires: Date.now() + 3300000,
    refreshing: 0,
  }
}

async function access(row, update) {
  const token = JSON.parse(open(row.credentials))
  if (row.expires > Date.now()) return token.access_token
  const lock = Date.now()
  const claimed = await read(
    update({ refreshing: lock })
      .eq('credentials', row.credentials)
      .lt('refreshing', lock - 60000)
      .select('user_id')
      .maybeSingle(),
  )
  if (!claimed) throw Error()
  const fresh = await exchange({
    grant_type: 'refresh_token',
    refresh_token: token.refresh_token,
  })
  if (fresh.account !== row.account) throw Error()
  await read(update(fresh).eq('refreshing', lock).select('user_id').single())
  return JSON.parse(open(fresh.credentials)).access_token
}

async function list(token, resource, filters = {}) {
  const params = new URLSearchParams({ limit: 100, ...filters })
  const items = []
  for (let page = 0; page < 20; page++) {
    const response = await fetch(
      'https://api.stripe.com/v1/' + resource + '?' + params,
      { headers: { Authorization: 'Bearer ' + token } },
    )
    if (!response.ok) {
      const error = Error()
      if ([401, 403].includes(response.status)) error.denied = resource
      throw error
    }
    const result = await response.json()
    items.push(...result.data)
    if (!result.has_more) return items
    params.set('starting_after', items.at(-1).id)
  }
  throw Error('Too many results')
}

export function paymentRows(charges, invoices, payouts) {
  return [
    ...charges.map((c) => ({
      id: c.id,
      date: c.created,
      customer: c.customer,
      name: c.billing_details?.name,
      email: c.billing_details?.email || c.receipt_email,
      currency: c.currency,
      amount:
        c.status === 'succeeded'
          ? c.amount_captured - c.amount_refunded
          : c.amount,
      status:
        c.status !== 'succeeded'
          ? c.status
          : !c.captured
            ? 'uncaptured'
            : c.refunded
              ? 'refunded'
              : c.amount_refunded
                ? 'part refunded'
                : 'paid',
    })),
    ...invoices.map((i) => ({
      id: i.id,
      date: i.created,
      customer: i.customer,
      name: i.customer_name,
      email: i.customer_email,
      currency: i.currency,
      amount: i.amount_remaining,
      status: 'outstanding',
    })),
    ...payouts.map((p) => ({
      id: p.id,
      date: p.created,
      name: 'Bank payout',
      currency: p.currency,
      amount: p.amount,
      status: 'payout ' + p.status,
    })),
  ].sort((a, b) => b.date - a.date)
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  const send = (data) => res.status(200).json(data)
  const fail = (status, error) => res.status(status).json({ error })
  try {
    if (req.method !== 'POST') return fail(405, 'POST required')
    const { supabase: db, user } = await requireAuthenticatedUser(req)
    const { action, state, code, clientId, customer, fee, currency } =
      req.body || {}
    const table = () => db.from('practice_stripe')
    const owned = (query) => query.eq('user_id', user.id)
    const update = (data) => owned(table().update(data))
    const branch =
      process.env.VERCEL_ENV === 'preview' &&
      process.env.VERCEL_GIT_COMMIT_REF === 'feature/stripe-payments-preview'
    const production = process.env.VERCEL_ENV === 'production'
    const store = production ? practiceStore(db, user.id)
      : branch && action !== 'snapshot' ? previewStore(user.id) : null
    if (action === 'disconnect') {
      if (store) {
        await store.remove()
        return send({ connected: false })
      }
      if (!process.env.PRACTICE_STRIPE_KEY)
        return fail(403, 'Stripe unavailable.')
      await read(owned(table().delete()))
      return send({ connected: false })
    }
    const subscription = await read(
      db
        .from('therapist_subscriptions')
        .select('status')
        .eq('therapist_id', user.id)
        .maybeSingle(),
    )
    const { plan } = resolvePlanEntitlements({ user, subscription })
    const eligible = ['professional', 'legacy'].includes(plan)
    const {
      PRACTICE_STRIPE_INSTALL: install,
      PRACTICE_STRIPE_REDIRECT: redirect,
      PRACTICE_STRIPE_KEY: key,
      INTEGRATION_ENCRYPTION_KEY: secret,
      VERCEL_ENV,
    } = process.env
    const direct = eligible && (branch || (production && !!store))
    const snapshot = action === 'snapshot'
    const connecting = action === 'remember'
    if (connecting && (!store || !direct))
      return fail(403, 'Connection unavailable.')
    if (snapshot && (!branch || !direct)) return fail(403, 'Live preview unavailable.')
    if (
      (snapshot || connecting) &&
      (typeof req.body.restricted !== 'string' ||
        !/^rk_live_[a-zA-Z0-9_]{16,256}$/.test(req.body.restricted))
    )
      return fail(
        400,
        'Only a restricted live key beginning rk_live_ is accepted.',
      )
    const saved = store ? await store.load() : null
    const ready =
      !snapshot && !store && Boolean(install && redirect && key && secret)
    const row = ready
      ? await read(owned(table().select('*')).maybeSingle())
      : null
    if (action === 'status')
      return send({
        eligible,
        direct,
        persistent: !!store,
        today: !!saved?.today,
        ready,
        preview: VERCEL_ENV === 'preview',
        connected: eligible && !!(saved || row?.credentials),
        installed: !!(saved || row?.credentials),
      })
    if (connecting) {
      if (saved) return fail(409, 'Disconnect the existing key first.')
      const restricted = req.body.restricted
      await Promise.all(
        ['charges', 'invoices', 'payouts', 'balance_transactions'].map(
          async (resource) => {
            const response = await fetch(
              'https://api.stripe.com/v1/' + resource + '?limit=1',
              {
                headers: { Authorization: 'Bearer ' + restricted },
                redirect: 'error',
              },
            )
            if (!response.ok)
              return Promise.reject(
                Object.assign(Error(), { denied: resource }),
              )
            await response.body?.cancel()
          },
        ),
      )
      await store.save({ restricted, matches: [], today: false })
      return send({ connected: true })
    }
    if (!snapshot && (!eligible || (!ready && !saved)))
      return fail(403, 'Stripe is unavailable for this account.')
    if (action === 'start' && !row?.credentials) {
      const url = new URL(install)
      if (url.origin !== 'https://marketplace.stripe.com') throw Error()
      const nonce = randomUUID()
      await read(
        table().upsert({
          user_id: user.id,
          nonce,
          deadline: Date.now() + 600000,
        }),
      )
      url.searchParams.set('redirect_uri', redirect)
      url.searchParams.set('state', nonce)
      return send({ url: url.href })
    }
    if (action === 'finish' && state && code && row?.nonce === state) {
      await read(
        update({ nonce: null })
          .eq('nonce', state)
          .gt('deadline', Date.now())
          .select('user_id')
          .single(),
      )
      const tokens = await exchange({ grant_type: 'authorization_code', code })
      await read(
        update(tokens)
          .is('credentials', null)
          .eq('deadline', row.deadline)
          .select('user_id')
          .single(),
      )
      return send({ connected: true })
    }
    if (saved && action === 'preference') {
      saved.today = req.body.today === true
      await store.save(saved)
      return send({ today: saved.today })
    }
    if (saved && action === 'summary' && saved.today) {
      const now = new Date()
      const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000
      const totals = {}
      for (const row of paymentRows(
        await list(saved.restricted, 'charges', { 'created[gte]': start }),
        [],
        [],
      )) {
        if (['paid', 'part refunded'].includes(row.status))
          totals[row.currency] = (totals[row.currency] || 0) + row.amount
      }
      return send({ totals })
    }
    if (!snapshot && !saved && !row?.credentials)
      return fail(409, 'Reconnect Stripe in Settings.')
    const links = () => db.from('practice_payment_links')
    if (action === 'link' || action === 'unlink') {
      if (typeof customer !== 'string' || !/^cus_[a-zA-Z0-9]+$/.test(customer)) throw Error()
      if (saved?.matches)
        saved.matches = saved.matches.filter((m) => m.customer !== customer)
      if (action === 'unlink') {
        if (!saved?.matches) await read(owned(links().delete()).eq('customer', customer))
      } else {
        await read(
          owned(db.from('clients').select('id')).eq('id', clientId).single(),
        )
        if (
          !/^[a-z]{3}$/.test(currency) ||
          (fee != null && (!Number.isFinite(fee) || fee < 0))
        )
          throw Error()
        if (saved?.matches)
          saved.matches.push({ customer, client_id: clientId, fee, currency })
        else
          await read(
            links().upsert({
              user_id: user.id,
              customer,
              client_id: clientId,
              fee,
              currency,
            }),
          )
      }
      if (saved?.matches) await store.save(saved)
      return send({ ok: true })
    }
    if (!snapshot && action !== 'report') return fail(400, 'Unknown action')
    const token = snapshot
      ? req.body.restricted
      : (saved?.restricted ?? (await access(row, update)))
    const [charges, invoices, payouts, ledger, clients, matches] =
      await Promise.all([
        list(token, 'charges'),
        list(token, 'invoices', { status: 'open' }),
        list(token, 'payouts'),
        list(token, 'balance_transactions'),
        snapshot
          ? []
          : read(owned(db.from('clients').select('id,display_name,email'))),
        snapshot
          ? []
          : (saved?.matches ??
            read(owned(links().select('customer,client_id,fee,currency')))),
      ])
    const rows = paymentRows(charges, invoices, payouts)
    const fees = ledger
      .filter(
        (t) =>
          t.fee &&
          ['charge', 'payment', 'refund', 'payment_refund'].includes(t.type),
      )
      .map((t) => ({ date: t.created, currency: t.currency, amount: t.fee }))
    return send({ rows, fees, clients, matches })
  } catch (error) {
    if (error.denied)
      return fail(
        403,
        'Stripe declined access to ' +
          error.denied +
          '. Check the restricted key and its read permissions.',
      )
    return fail(
      error.status === 401 ? 401 : 502,
      'Unable to load Stripe. Check the connection and permissions or retry shortly.',
    )
  }
}
