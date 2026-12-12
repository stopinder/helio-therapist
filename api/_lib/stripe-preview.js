import { createClient } from '@supabase/supabase-js'
import {
  createHmac,
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from 'node:crypto'

export function previewStore(userId) {
  const { STRIPE_PREVIEW_MASTER, STRIPE_PREVIEW_PUBLISHABLE } = process.env
  if (!STRIPE_PREVIEW_MASTER || !STRIPE_PREVIEW_PUBLISHABLE) return null
  const master = Buffer.from(STRIPE_PREVIEW_MASTER, 'base64')
  if (master.length !== 32) throw Error()
  const derive = (purpose) =>
    createHmac('sha256', master).update(purpose).digest()
  const owner = derive('owner:' + userId).toString('hex')
  const secret = derive('cipher:' + userId)
  const db = createClient(
    'https://ojygqgykjjfsuxbxreji.supabase.co',
    STRIPE_PREVIEW_PUBLISHABLE,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          'x-practice-access': derive('storage').toString('hex'),
          'x-practice-owner': owner,
        },
      },
    },
  )
  const table = () => db.from('preview_stripe_connections')
  async function check(query) {
    const { data, error } = await query
    if (error) throw Error()
    return data
  }
  let version
  return {
    async load() {
      const row = await check(
        table().select('version,payload').eq('owner', owner).maybeSingle(),
      )
      if (!row) return null
      version = row.version
      const [iv, tag, data] = row.payload
        .split('.')
        .map((v) => Buffer.from(v, 'base64url'))
      const cipher = createDecipheriv('aes-256-gcm', secret, iv)
      cipher.setAuthTag(tag)
      return JSON.parse(
        Buffer.concat([cipher.update(data), cipher.final()]).toString(),
      )
    },
    async save(record) {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', secret, iv)
      const data = Buffer.concat([
        cipher.update(JSON.stringify(record)),
        cipher.final(),
      ])
      const payload = [iv, cipher.getAuthTag(), data]
        .map((v) => v.toString('base64url'))
        .join('.')
      const row = { owner, version: randomUUID(), payload }
      const q = version
        ? table().update(row).eq('owner', owner).eq('version', version)
        : table().insert(row)
      await check(q.select('version').single())
      version = row.version
    },
    async remove() {
      await check(
        table().delete().eq('owner', owner).select('version').single(),
      )
    },
  }
}
