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
    assert.equal(reply, 'I’ll leave that interpretation aside.')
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

const prior = [{ you: 'He used the word test.', reply: 'You both said test.' }]
async function exchange(writing, content, check = () => {}) {
  return (
    await reviewJournal({
      body: { ...body, writing, history: prior },
      generate: async ({ messages }) => {
        check(messages)
        return { completion: { choices: [{ message: { content } }] } }
      },
    })
  ).reply
}
test('correction with an enquiry retains reviewed context and permits a fresh observation', async () => {
  const line =
    'That just repeats my words. He refused a test. I offered one. What part did I play?'
  const observation =
    'Could your offer have put him in the position of refusing again?'
  assert.equal(
    await exchange(line, observation, (m) => {
      assert.deepEqual(JSON.parse(m[1].content).previous, prior)
      assert.match(m.at(-2).content, /Reconsider/)
    }),
    observation,
  )
})
test('disagreement with a request for supervision prioritises the requested question', async () => {
  const question = 'How did my relief affect what I heard in his hesitation?'
  assert.equal(
    await exchange(
      'I disagree. What question can I take to supervision?',
      question,
      (m) => {
        assert.match(m.at(-2).content, /first-person/)
      },
    ),
    question,
  )
})
test('rejects a recycled answer even with punctuation changes', async () => {
  const line = 'You missed the difference. What was my part?'
  assert.doesNotMatch(
    await exchange(line, 'YOU BOTH SAID “TEST”!'),
    /both said/i,
  )
})
test('quiet takes priority over correction without another model call', async () => {
  assert.equal(
    await exchange('I disagree. Please stop.', '', () => assert.fail()),
    'Of course.',
  )
})
test('declines claims of hidden intent even in a relational enquiry', async () => {
  for (const claim of [
    'You both unconsciously agreed to avoid this.',
    'Deep down he preferred to stay silent.',
    'You were colluding with his resistance.',
  ]) {
    assert.notEqual(
      await exchange('What might we have been doing together?', claim),
      claim,
    )
  }
})
test('allows an open reciprocal hypothesis without extra calls or extra history', async () => {
  const question =
    'Could your offer of an easier task have given him another answer to get right?'
  let calls = 0
  assert.equal(
    await exchange(
      'I offered an easier task. He wanted to get it right. What happened between us?',
      question,
      (m) => {
        calls++
        assert.deepEqual(JSON.parse(m[1].content).previous, prior)
      },
    ),
    question,
  )
  assert.equal(calls, 1)
})

test('shared questions cannot reverse speakers or put the AI into the therapy room', async () => {
  const { combineReflection } =
    await import('../api/_lib/practice-reflection.js')
  for (const together of [
    'Could this be something I might explore with you?',
    'Could the idea, as you suggested, leave them an option?',
  ]) {
    assert.equal(
      combineReflection({
        reflection: 'You asked about a next step.',
        together,
        difference: 'They might be choosing freely.',
      }),
      'You asked about a next step.',
    )
  }
})
test('drops prefatory recap before a standalone shared enquiry', async () => {
  const question = 'Could your question invite another effort to get it right?'
  assert.equal(
    await exchange(
      'What might we be doing together?',
      'You both noticed it at the same time. ' + question,
    ),
    question,
  )
})
