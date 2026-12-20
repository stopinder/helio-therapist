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
test('a correction starts from the new words without carrying an earlier interpretation forward', async () => {
  await reviewJournal({
    body: {
      ...body,
      writing: 'No, it was different.',
      context: 'older context',
      history: [{ you: 'older words', reply: 'older theory' }],
    },
    generate: async ({ messages }) => {
      assert.ok(!JSON.stringify(messages).includes('older'))
      assert.equal(
        JSON.parse(messages.at(-1).content).latest,
        'No, it was different.',
      )
      return {
        completion: { choices: [{ message: { content: 'Understood.' } }] },
      }
    },
  })
})
test('a correction cannot yield an invented bodily explanation or another question', async () => {
  for (const content of [
    'That caused tension.',
    'Why was that?',
    'I held my breath.',
  ]) {
    const { reply } = await reviewJournal({
      body: { ...body, writing: 'No. I held my breath.' },
      generate: async () => ({
        completion: { choices: [{ message: { content } }] },
      }),
    })
    assert.equal(
      reply,
      content === 'I held my breath.'
        ? '“I held my breath.”'
        : 'I’ll leave that interpretation aside.',
    )
  }
})
test('keeps quiet requests free of follow-up questions', async () => {
  const { reply } = await reviewJournal({
    body: { ...body, writing: 'No more questions please.' },
    generate: async () => ({
      completion: { choices: [{ message: { content: 'What happened?' } }] },
    }),
  })
  assert.ok(!reply.includes('?'))
})
