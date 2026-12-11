import crypto from 'crypto'
import { requireAuthenticatedUser } from './_lib/supabase.js'

import { RESOURCE_MESSAGE_FOOTER, RESOURCE_MESSAGE_LIMIT, RESOURCE_SUBJECT_LIMIT, resourceEmailAvailable, resourceLinkLabel, resourceMessageText } from '../src/lib/resourceMessage.js'

const RESEND_API = 'https://api.resend.com'
const DEFAULT_FROM = 'Helios <hello@helio.works>'
const clean = (value, maximum = 1600) => String(value || '').trim().slice(0, maximum)
const tokenHash = token => crypto.createHash('sha256').update(String(token || '')).digest('hex')
const escapeHtml = value => String(value || '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])

function baseUrl(req) {
  const forwarded = clean(req.headers['x-forwarded-host'], 200)
  const host = forwarded || clean(req.headers.host, 200)
  const allowed = host === 'therapyworks.works'
    || host === 'helio.works'
    || host.endsWith('.vercel.app')
    || host.startsWith('localhost:')
  if (!allowed) return 'https://therapyworks.works'
  const protocol = host.startsWith('localhost:') ? 'http' : 'https'
  return `${protocol}://${host}`
}

async function resendEmail(payload, idempotencyKey) {
  const apiKey = clean(process.env.RESEND_API_KEY, 500)
  if (!apiKey) throw new Error('Email delivery is not configured.')
  const response = await fetch(`${RESEND_API}/emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(payload)
  })
  if (!response.ok) {
    throw new Error('The email could not be sent.')
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  try {
    const { supabase, user } = await requireAuthenticatedUser(req)
    const clientId = clean(req.body?.clientId, 80)
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 8) : []
    if (!clientId || !items.length) return res.status(400).json({ error: 'Client and at least one resource link are required.' })

    const { data: client, error: clientError } = await supabase.from('clients')
      .select('id,display_name,email')
      .eq('id', clientId)
      .eq('archived', false)
      .eq('user_id', user.id)
      .maybeSingle()
    if (clientError) throw clientError
    if (!client) return res.status(404).json({ error: 'Client not found.' })
    const email = clean(client.email, 320).toLowerCase()
    if (!email) return res.status(400).json({ error: 'This client does not have an email address.' })

    if (req.body?.expectedEmail && clean(req.body.expectedEmail, 320).toLowerCase() !== email) {
      return res.status(409).json({ error: 'The client email has changed. Check the client record before sending.' })
    }

    if (!resourceEmailAvailable(email)) return res.status(400).json({ error: 'This address cannot receive email. Copy the full message to share separately.' })

    const customMessage = req.body?.message !== undefined || req.body?.subject !== undefined
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : ''
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : ''
    if (customMessage && (!req.body?.expectedEmail || !subject || !message || /[\r\n]/.test(subject) || subject.length > RESOURCE_SUBJECT_LIMIT || message.length > RESOURCE_MESSAGE_LIMIT)) {
      return res.status(400).json({ error: 'Confirm the recipient and enter a valid subject and message.' })
    }

    const verified = []
    for (const item of items) {
      const assignmentId = clean(item?.assignmentId, 80)
      const token = clean(item?.token, 500)
      if (!assignmentId || token.length < 32) return res.status(400).json({ error: 'A secure resource link is incomplete.' })
      const { data: assignment, error } = await supabase.from('client_request_items')
        .select('id,client_request_id,client_access_expires_at')
        .eq('id', assignmentId)
        .eq('client_id', clientId)
        .eq('user_id', user.id)
        .eq('client_access_token_hash', tokenHash(token))
        .in('status', ['sent', 'opened', 'in_progress'])
        .maybeSingle()
      if (error) throw error
      if (!assignment || (assignment.client_access_expires_at && new Date(assignment.client_access_expires_at) < new Date())) return res.status(403).json({ error: 'A resource link could not be verified.' })
      verified.push({
        assignmentId,
        requestId: assignment.client_request_id,
        token
      })
    }

    const { data: profile } = await supabase.from('profiles')
      .select('full_name,practice_name')
      .eq('id', user.id)
      .maybeSingle()
    const therapist = clean(profile?.full_name || user.user_metadata?.full_name || 'Your therapist', 120)
    const practice = clean(profile?.practice_name || 'Helios', 120)
    const origin = baseUrl(req)
    const links = verified.map((item, index) => ({
      title: resourceLinkLabel(verified.length, index),
      url: `${origin}/complete?token=${encodeURIComponent(item.token)}`
    }))

    const linkHtml = links.map(item => `<p style="margin:0 0 14px"><a href="${escapeHtml(item.url)}" style="display:inline-block;background:#31584f;color:white;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(item.title)}</a></p>`).join('')
    const invitation = customMessage ? message : `Hello,\n\n${therapist} has sent you ${links.length === 1 ? 'a resource' : 'some resources'} to complete or review securely through ${practice}.`
    const emailSubject = customMessage ? subject : `${therapist} has sent you ${links.length === 1 ? 'a secure practice resource' : 'secure practice resources'}`
    const messageHtml = invitation.split(/\r?\n\s*\r?\n/).map(paragraph => `<p>${escapeHtml(paragraph).replace(/\r?\n/g, '<br>')}</p>`).join('')

    const payload = {
      from: clean(process.env.RESEND_FROM_EMAIL || DEFAULT_FROM, 320),
      to: [email],
      subject: emailSubject,
      html: `<div style="font-family:Arial,sans-serif;color:#284548;line-height:1.6;max-width:620px;margin:auto">${messageHtml}${linkHtml}<p>${escapeHtml(RESOURCE_MESSAGE_FOOTER)}</p></div>`,
      text: resourceMessageText(invitation, links)
    }
    await resendEmail(payload, tokenHash(JSON.stringify(payload)))

    const requestIds = [...new Set(verified.map(item => item.requestId).filter(Boolean))]
    if (requestIds.length) {
      await supabase.from('client_requests')
        .update({ delivery_channel: 'email' })
        .in('id', requestIds)
        .eq('user_id', user.id)
    }

    return res.status(200).json({ sent: true, email })
  } catch (error) {
    console.error('[Resource delivery]', error.message)
    return res.status(error.status || 500).json({ error: error.message || 'The resource email could not be sent.' })
  }
}
