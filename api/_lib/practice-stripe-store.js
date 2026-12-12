import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

// Production only. Bind each ciphertext to the authenticated therapist.
export function practiceStore(db, userId) {
  const key = Buffer.from(process.env.PRACTICE_STRIPE_MASTER || '', 'base64')
  if (key.length !== 32) return null
  const table = () => db.from('practice_stripe')
  const owned = query => query.eq('user_id', userId).in('account', ['restricted', 'oauth'])
  const aad = Buffer.from('practice-stripe:' + userId)
  let previous
  async function check(query) {
    const { data, error } = await query
    if (error) throw Error()
    return data
  }
  return {
    async load() {
      const row = await check(owned(table().select('credentials')).maybeSingle())
      if (!row) return null
      previous = row.credentials
      const [iv, tag, body] = previous.split('.').map(v => Buffer.from(v, 'base64url'))
      const cipher = createDecipheriv('aes-256-gcm', key, iv)
      cipher.setAAD(aad)
      cipher.setAuthTag(tag)
      return JSON.parse(Buffer.concat([cipher.update(body), cipher.final()]).toString())
    },
    async save({ restricted, oauth, today }) {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key, iv)
      cipher.setAAD(aad)
      const body = Buffer.concat([cipher.update(JSON.stringify({ restricted, oauth, today })), cipher.final()])
      const credentials = [iv, cipher.getAuthTag(), body].map(v => v.toString('base64url')).join('.')
      const query = previous
        ? owned(table().update({ credentials })).eq('credentials', previous)
        : table().insert({ user_id: userId, account: oauth ? 'oauth' : 'restricted', credentials })
      await check(query.select('user_id').single())
      previous = credentials
    },
    async remove() {
      await check(owned(table().delete()).select('user_id').single())
    }
  }
}
