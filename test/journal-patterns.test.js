import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewJournal, journalVersion } from '../api/_lib/journal-patterns.js'
import { writing } from '../scripts/qa/daniel-journal.js'
const entries = writing.map((text, i) => ({
  text,
  id: '00000000-0000-4000-8000-00000000000' + i,
}))
const body = { consent: true, version: journalVersion, entries }
function fixture(count = 5) {
  const db = {
    from(t) {
      assert.equal(t, 'private_reflections')
      return this
    },
    select(k) {
      assert.equal(k, 'id')
      return this
    },
    eq(k, v) {
      assert.deepEqual([k, v], ['user_id', 'owner'])
      return this
    },
    in() {
      return { data: entries.slice(0, count) }
    },
  }
  return {
    db,
    userId: 'owner',
    body,
    generate: () => assert.fail('provider called'),
  }
}
test('consent is strictly affirmative and versioned before database access', async () => {
  for (const override of [
    { consent: false },
    { consent: 'true' },
    { consent: undefined },
    { version: 'old' },
    { entries: [entries[0]] },
    { entries: [entries[0], entries[0]] },
  ]) {
    await assert.rejects(
      reviewJournal({ ...fixture(), db: null, body: { ...body, ...override } }),
      { status: 400 },
    )
  }
})
test('unowned entries fail before generation', async () =>
  assert.rejects(reviewJournal(fixture(4)), { status: 404 }))
const pattern = {
  pattern: 'Planning',
  reading: 'Reading',
  alternative: 'Exception',
  question: 'What happens?',
  evidence: [
    { entry: 1, quote: 'I felt my shoulders lift.' },
    { entry: 2, quote: 'I offered a list.' },
  ],
}
const generate = (patterns) => async (req) => {
  assert.equal(req.maxRetries, 0)
  assert.deepEqual(
    JSON.parse(req.messages[1].content),
    writing.map((text, i) => ({ entry: i + 1, text })),
  )
  return {
    completion: {
      choices: [{ message: { content: JSON.stringify({ patterns }) } }],
    },
  }
}
test('only numbered reviewed excerpts reach the model and exact evidence is returned', async () => {
  for (const patterns of [[pattern], []])
    assert.deepEqual(
      await reviewJournal({ ...fixture(), generate: generate(patterns) }),
      { patterns },
    )
})
test('rejects fabricated evidence and repeated citations from one entry', async () => {
  for (const second of [
    { entry: 2, quote: 'Invented quotation' },
    pattern.evidence[0],
  ]) {
    await assert.rejects(
      reviewJournal({
        ...fixture(),
        generate: generate([
          { ...pattern, evidence: [pattern.evidence[0], second] },
        ]),
      }),
      { status: 502 },
    )
  }
})
test('a copied passage or leading question cannot replace reflection', async () => {
  for (const change of [
    { reading: 'I offered a list.' },
    { question: 'What am I avoiding here?' },
  ])
    await assert.rejects(
      reviewJournal({
        ...fixture(),
        generate: generate([{ ...pattern, ...change }]),
      }),
      { status: 502 },
    )
})
