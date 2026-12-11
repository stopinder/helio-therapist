import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareResourceContent, resourceAttachmentLink } from '../api/_lib/resource-content.js'

function storageMock() {
  const calls = []
  const supabase = { storage: { from(bucket) {
    assert.equal(bucket, 'practice-resource-files')
    return {
      async upload(path, bytes, options) {
        calls.push({ path, bytes, options })
        return { error: null }
      },
      async createSignedUrl(path, seconds, options) {
        calls.push({ path, seconds, options })
        return { data: { signedUrl: 'https://storage.example.test/signed' } }
      }
    }
  } } }
  return { supabase, calls }
}

test('pasted resources contain plain text, with attachment metadata controlled by the server', async () => {
  const { supabase, calls } = storageMock()
  const form = await prepareResourceContent(supabase, 'owner', {
    items: [], contentText: '  Read this first.  ', attachment: { path: 'other/file.pdf' }
  })
  assert.deepEqual(form, { items: [], contentText: 'Read this first.' })
  assert.equal(calls.length, 0)
})

test('PDF is stored privately and only a matching owner path is signed', async () => {
  const { supabase, calls } = storageMock()
  const file = { name: 'Worksheet.pdf', data: Buffer.from('%PDF-1.7\n').toString('base64') }
  const form = await prepareResourceContent(supabase, 'owner', { items: [] }, file)
  assert.match(form.attachment.path, /^owner\/[0-9a-f-]{36}\.pdf$/)
  assert.deepEqual(calls[0].options, { contentType: 'application/pdf', upsert: false })
  assert.equal(await resourceAttachmentLink(supabase, 'other', form.attachment), null)
  assert.equal((await resourceAttachmentLink(supabase, 'owner', form.attachment)).name, 'Worksheet.pdf')
  assert.equal(calls[1].seconds, 300)
  await assert.rejects(prepareResourceContent(supabase, 'owner', {}, { ...file, data: 'PGh0bWw+' }), { status: 400 })
})
