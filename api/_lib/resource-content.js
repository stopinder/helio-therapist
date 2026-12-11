import { randomUUID } from 'node:crypto'
import { RESOURCE_FILE_BUCKET, RESOURCE_FILE_LIMIT, RESOURCE_TEXT_LIMIT, resourceContentText } from '../../src/lib/resourceContent.js'

const invalid = message => Object.assign(new Error(message), { status: 400 })

export async function prepareResourceContent(supabase, userId, definition, file, existingAttachment) {
  const { attachment: ignoredAttachment, contentText: ignoredText, ...form } = definition
  const contentText = resourceContentText(definition).trim()
  if (contentText.length > RESOURCE_TEXT_LIMIT) throw invalid('The resource text is too long.')
  if (contentText) form.contentText = contentText
  if (existingAttachment) form.attachment = existingAttachment
  if (!file) return form

  const name = typeof file.name === 'string' ? file.name.replace(/[\x00-\x1f\x7f/\\]/g, '').slice(0, 180) : ''
  if (!/\.pdf$/i.test(name) || typeof file.data !== 'string' || file.data.length > Math.ceil(RESOURCE_FILE_LIMIT / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(file.data)) {
    throw invalid('Choose a PDF up to 2 MB.')
  }
  const bytes = Buffer.from(file.data, 'base64')
  if (bytes.length > RESOURCE_FILE_LIMIT || bytes.subarray(0, 5).toString() !== '%PDF-') {
    throw invalid('Choose a valid PDF up to 2 MB.')
  }

  const path = `${userId}/${randomUUID()}.pdf`
  const { error } = await supabase.storage.from(RESOURCE_FILE_BUCKET).upload(path, bytes, {
    contentType: 'application/pdf',
    upsert: false
  })
  if (error) throw error
  form.attachment = { path, name }
  return form
}

export async function resourceAttachmentLink(supabase, userId, attachment) {
  if (!attachment || typeof attachment.path !== 'string' || !attachment.path.startsWith(`${userId}/`) ||
    !/^[0-9a-f-]{36}\.pdf$/.test(attachment.path.slice(userId.length + 1))) return null
  const { data, error } = await supabase.storage.from(RESOURCE_FILE_BUCKET).createSignedUrl(attachment.path, 300, { download: attachment.name })
  if (error) throw error
  return { name: attachment.name, url: data.signedUrl }
}
