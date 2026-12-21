// @vitest-environment node
import { it, expect, vi } from 'vitest'
import {
  completeChat,
  liveResponse,
  strings,
  fields,
} from '../../api/_lib/live-response.js'
import { liveRequest } from './liveResponse.js'

it.each([
  ['Ask Helios', fields.clinical, 'directAnswer'],
  ['Individual reflection', fields.reflection, 'reflection'],
  ['Multiple sessions', fields.reflection, 'together'],
  ['Clinical summary', fields.summary, 'opening'],
  ['Exercise', fields.summary, 'betweenSession'],
  ['Capture', fields.capture, 'sessionThemes'],
  ['Dialogue', null, null],
])(
  '%s streams before the final result and retains usage',
  async (_, keys, key) => {
    const transport = new TransformStream()
    const writer = transport.writable.getWriter()
    const write = (s) => {
      for (const byte of new TextEncoder().encode(s))
        writer.write(Uint8Array.of(byte))
    }
    const { res, delta } = liveResponse(
      { headers: { accept: 'application/x-ndjson' } },
      {
        setHeader: vi.fn(),
        write,
        end: (s) => {
          write(s)
          writer.close()
        },
      },
    )
    const preview = []
    let received
    const first = new Promise((resolve) => {
      received = resolve
    })
    const pending = liveRequest(
      async () =>
        new Response(transport.readable, {
          headers: { 'content-type': 'application/x-ndjson' },
        }),
      '/',
      {},
      (s) => {
        preview.push(s)
        if (s.includes('Daniel')) received()
      },
    )
    const text = 'Daniel said “maybe”\n"Coffee"'
    const raw = keys
      ? JSON.stringify({ secret: 'excluded', [key]: text })
      : text
    const create = vi.fn(async function* () {
      for (const c of raw) yield { choices: [{ delta: { content: c } }] }
      await first
      yield { choices: [{ finish_reason: 'stop' }] }
      yield { choices: [], usage: { total_tokens: 96 } }
    })
    const result = await completeChat(
      { chat: { completions: { create } } },
      {},
      keys ? strings(keys, delta) : delta,
    )
    expect(create.mock.calls[0][0].stream).toBe(true)
    expect(result.usage.total_tokens).toBe(96)
    expect(result.choices[0].message.content).toBe(raw)
    expect(preview.join('')).not.toContain('excluded')
    res.status(200).json({ answer: 'checked' })
    expect(await (await pending).json()).toEqual({ answer: 'checked' })
    expect(preview.at(-2)).toBe(text)
    expect(preview.at(-1)).toBe('')
  },
)
it('discards an interrupted draft', async () => {
  const cb = vi.fn()
  await expect(
    liveRequest(
      async () =>
        new Response('{"delta":"draft"}\n', {
          headers: { 'content-type': 'application/x-ndjson' },
        }),
      '/',
      {},
      cb,
    ),
  ).rejects.toThrow('interrupted')
  expect(cb).toHaveBeenLastCalledWith('')
})
it('preserves late validation errors', async () => {
  const r = await liveRequest(
    async () =>
      new Response(
        '{"delta":"draft"}\n{"status":409,"payload":{"success":false}}\n',
        { headers: { 'content-type': 'application/x-ndjson' } },
      ),
    '/',
    {},
    vi.fn(),
  )
  expect(r.status).toBe(409)
  expect(r.ok).toBe(false)
})
