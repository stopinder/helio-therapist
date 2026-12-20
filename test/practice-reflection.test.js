import test from 'node:test'
import assert from 'node:assert/strict'
import { reflectOnPractice } from '../api/_lib/practice-reflection.js'

const id = (n) => '11111111-2222-4333-8444-' + String(n).padStart(12, '0')
function fixture() {
  const clientId = id(1),
    userId = id(2)
  const sessions = [3, 4, 5, 6, 7].map((n) => ({
    client_id: clientId,
    user_id: userId,
    id: id(n),
    occurred_at: '2026-04-0' + n,
    status: 'completed',
    version: 1,
    notes: JSON.stringify({
      sessionThemes: 'I paused and listened during meeting ' + n,
    }),
  }))
  const transcript = {
    id: id(9),
    session_ref: id(3),
    client_id: clientId,
    therapist_user_id: userId,
    source_version: 1,
    deleted_at: null,
    original_transcript: 'Client: Silence.\nTherapist: What did you notice?',
  }
  const tables = {
    clients: [
      { id: clientId, user_id: userId, display_name: 'Fictional Client' },
    ],
    sessions,
    zoom_transcripts: [transcript],
    session_capture_drafts: [],
  }
  const db = {
    from(table) {
      let data = structuredClone(tables[table])
      return {
        select() {
          return this
        },
        eq(k, v) {
          data = data.filter((r) => r[k] === v)
          return this
        },
        is(k, v) {
          return this.eq(k, v)
        },
        in(k, vs) {
          data = data.filter((r) => vs.includes(r[k]))
          return this
        },
        order() {
          return this
        },
        maybeSingle() {
          return { data: data[0] }
        },
        then(ok) {
          ok({ data })
        },
      }
    },
  }
  let calls = 0
  const params = {
    db,
    userId,
    clientId,
    sessionIds: [id(3), id(4)],
    generate: async (request) => {
      calls++
      assert.ok(
        JSON.stringify({
          messages: request.messages,
          responseFormat: request.responseFormat,
        }).length <= 12000,
      )
      assert.doesNotMatch(
        request.messages[1].content,
        /Fictional Client|11111111|private diary/,
      )
      const sources = JSON.parse(request.messages[1].content)
      const result = {
        observations: Object.fromEntries(
          sources.map(({ source }) => [
            'session_' + source,
            { turn: 1, observation: 'Pause' },
          ]),
        ),
        reflection: 'Possible pause',
        together: 'Might a reply invite you to ask again?', difference: 'They chose to continue.' ,
        exchange: 'A reply.',
        tension: 'Two readings.',
        assumptions: 'How?',
        pace: 'When?',
        unexplored: 'Where?',
        supervision: 'Why?',
      }
      return {
        completion: {
          choices: [{ message: { content: JSON.stringify(result) } }],
        },
      }
    },
  }
  return { params, sessions, transcript, calls: () => calls }
}
for (const count of [1, 2, 5])
  test('one metered call for ' + count + ' selected sessions', async () => {
    const { params, sessions, calls } = fixture()
    params.sessionIds = sessions.slice(0, count).map((s) => s.id)
    const answer = await reflectOnPractice(params)
    assert.match(answer.reflection,/Might a reply invite you/)
    assert.equal(calls(), 1)
    assert.equal(answer.evidence.length, count)
    assert.equal(answer.evidence[0].kind, 'Transcript')
    if (count > 1) assert.equal(answer.evidence[1].kind, 'Clinical record')
  })
for (const [name, mutate] of Object.entries({
  duplicate: ({ params }) => (params.sessionIds = [id(3), id(3)]),
  foreign: ({ sessions }) => (sessions[0].client_id = id(99)),
  wrongOwner: ({ sessions }) => (sessions[1].user_id = id(99)),
  pending: ({ transcript }) =>
    (transcript.source_review = { state: 'needs_review' }),
  separated: ({ transcript }) =>
    (transcript.source_review = { state: 'separated' }),
  incomplete: ({ sessions }) => (sessions[1].status = 'in_progress'),
  missing: ({ sessions }) => (sessions[1].notes = ''),
  tooMany: ({ params }) => (params.sessionIds = [3, 4, 5, 6, 7, 8].map(id)),
}))
  test('blocks before metering: ' + name, async () => {
    const f = fixture()
    mutate(f)
    await assert.rejects(reflectOnPractice(f.params), { status: 409 })
    assert.equal(f.calls(), 0)
  })
test('rejects a fabricated quote', async () => {
  const { params } = fixture(),
    run = params.generate
  params.generate = async (r) => {
    const out = await run(r)
    const payload = JSON.parse(out.completion.choices[0].message.content)
    payload.observations.session_1.fragment = 'fabricated'
    out.completion.choices[0].message.content = JSON.stringify(payload)
    return out
  }
  await assert.rejects(reflectOnPractice(params), { status: 502 })
})
test('does not release results after source reassignment', async () => {
  const { params, transcript } = fixture(),
    run = params.generate
  params.generate = (r) => {
    transcript.client_id = id(10)
    return run(r)
  }
  await assert.rejects(reflectOnPractice(params), { status: 409 })
})
