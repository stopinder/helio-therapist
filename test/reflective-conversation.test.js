import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewJournal } from '../api/_lib/journal-patterns.js'
const body = {
  version: 'journal-dialogue-v1',
  consent: true,
  context: '',
  history: [],
  writing: 'I held my breath.',
}
test('rejects missing consent, invalid history and excessive context before AI', async () => {
  for (const delta of [
    { consent: false },
    { consent: 'true' },
    { writing: '' },
    { history: [{}] },
    { history: Array(5).fill({ you: 'a', reply: 'b' }) },
    { context: 'a'.repeat(8001) },
  ]) {
    await assert.rejects(
      reviewJournal({
        body: { ...body, ...delta },
        generate: () => assert.fail(),
      }),
      (e) => [400, 413].includes(e.status),
    )
  }
})
test('only sends reviewed dialogue fields, no lookup or persistence', async () => {
  const result = await reviewJournal({
    body: {
      ...body,
      secret: 'hidden',
      history: [{ you: 'hello', reply: 'hi', original: 'hidden' }],
    },
    generate: async (options) => {
      assert.ok(!JSON.stringify(options).includes('hidden'))
      return {
        completion: {
          choices: [{ message: { content: 'What did you notice?' } }],
        },
      }
    },
  })
  assert.equal(result.reply, 'What did you notice?')
})
