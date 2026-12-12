import { handleReturn } from './_lib/practice-oauth.js'

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  return handleReturn(req, res)
}
