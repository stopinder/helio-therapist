import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { daniel } from '../scripts/qa/daniel-sessions.js'
import {
  unsupportedCue,
  verifiedPersonalQuote,
  combineReflection,
  distinctSentences,
  roleText,
  personalQuestion,
  checkedReflection,
  generatePracticeReflection,
} from '../api/_lib/practice-reflection.js'

test('all five synthetic encounters match deployed seed and label boundaries', () => {
  const sql = readFileSync(
    new URL(
      '../supabase/migrations/20261220171000_daniel_reflection_history.sql',
      import.meta.url,
    ),
    'utf8',
  )
  assert.deepEqual(JSON.parse(sql.split('$story$')[1]), daniel)
  for (const session of daniel) {
    const text = roleText(session.text)
    assert.equal(text, roleText(session.text.replaceAll('\n', '\\n')))
    assert.equal(text.match(/^Therapist:/gm).length, 3)
    assert.equal(text.match(/^Client:/gm).length, 4)
  }
})
test('client coffee suggestion cannot serve as therapist evidence', () => {
  const sources = [
    { kind: 'Transcript', source: 1, passages: [roleText(daniel.at(-1).text)] },
  ]
  const item = {
    source: 1,
    fragment: 'A coffee with someone from work.',
    observation: 'The therapist suggested coffee.',
  }
  const result = {
    observations: [item],
    reflection: 'Reflection',
    noticed: 'What?',
    assumptions: 'How?',
    pace: 'When?',
    unexplored: 'Where?',
    supervision: 'Why?',
  }
  assert.throws(() => checkedReflection(result, sources), {
    code: 'PRACTICE_EVIDENCE',
  })
  item.fragment =
    'What would be small enough to test without making this an ordeal?'
  item.observation = 'The therapist asked about scale.'
  assert.equal(
    checkedReflection(
      { ...result, reflection: 'In session_1, you asked.' },
      sources,
    ).reflection,
    'In session 1, you asked.',
  )
  for (const change of [
    { supervision: 'How do I navigate my discomfort?' },
    { reflection: 'In session 3, you asked.' },
    { supervision: 'What?' },
    { supervision: 'Why a list in session 3?' },
  ]) {
    assert.throws(() => checkedReflection({ ...result, ...change }, sources), {
      code: 'PRACTICE_EVIDENCE',
    })
  }
  assert.equal(
    checkedReflection(result, sources).evidence[0].speaker,
    'Therapist',
  )
})
test('unknown speakers and inline attributions are not primary evidence', () => {
  assert.equal(roleText('Speaker 2: Where shall we begin?'), '')
  assert.equal(roleText('Client: Therapist: Where shall we begin?'), '')
})
test('the five-session case fits the AI budget and requires evidence from all five sources', async () => {
  const sources = daniel.map(({ text }, i) => ({
    source: i + 1,
    kind: 'Transcript',
    passages: [roleText(text)],
  }))
  let sent = false
  await assert.rejects(
    generatePracticeReflection(sources, async (request) => {
      sent = true
      assert.ok(JSON.stringify(request).length < 12000)
      assert.match(request.messages[0].content, /reciprocal pattern/)
      assert.equal(request.promptVersion, 'practice-reflection-v5')
      assert.equal(JSON.parse(request.messages[1].content).length, 5)
      assert.equal(
        JSON.parse(request.messages[1].content).at(-1).finalExchange.client,
        'A coffee with someone from work. Twenty minutes, maybe.',
      )
      return {
        completion: {
          choices: [{ message: { content: '{"observations":[]}' } }],
        },
      }
    }),
    { code: 'PRACTICE_EVIDENCE' },
  )
  assert.ok(sent)
})

test('confirmed identities override apparent labels and resolve numbered speakers', () => {
  assert.equal(
    roleText('Therapist: Would you like coffee?', { Therapist: 'Client' }),
    '',
  )
  assert.equal(
    roleText('Speaker 2: Where shall we begin?', { 'Speaker 2': 'Therapist' }),
    'Therapist: Where shall we begin?',
  )
})
test('the model selects a therapist turn, never supplies the quotation itself', async () => {
  const sources = [
    { source: 1, kind: 'Transcript', passages: [roleText(daniel.at(-1).text)] },
  ]
  const run = (turn) =>
    generatePracticeReflection(sources, async (request) => {
      assert.match(request.messages[0].content, /Stay within this encounter/)
      assert.deepEqual(
        request.responseFormat.json_schema.schema.properties.observations
          .properties.session_1.properties.turn.enum,
        [1, 2, 3],
      )
      const result = {
        observations: {
          session_1: { turn, observation: 'Asks about a manageable step.' },
        },
        reflection: 'Reflection',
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
    })
  const result = await run(3)
  assert.ok(result.noticed.includes(result.evidence[0].fragment))
  assert.match(result.noticed, /attention/)
  assert.equal(
    result.evidence[0].fragment,
    'What would be small enough to test without making this an ordeal?',
  )
  await assert.rejects(run(4), { code: 'PRACTICE_EVIDENCE' })
})

test('same evidence yields different open questions by mode and focus', () => {
  const transcript = { kind: 'Transcript' }
  const evidence = [{ fragment: 'We can take our time.' }]
  const questions = [1, 5].flatMap((n) =>
    ['pace', 'choice', 'attention'].map((angle) =>
      personalQuestion(
        Array(n).fill(transcript),
        Array(n).fill(evidence[0]),
        angle,
      ),
    ),
  )
  assert.equal(new Set(questions).size, 6)
  assert.ok(
    questions.every((q) => q.includes(evidence[0].fragment) && q.endsWith('?')),
  )
  assert.doesNotMatch(
    personalQuestion([{ kind: 'Clinical record' }], evidence, 'pace'),
    /We can take/,
  )
})

test('five full record excerpts fit the existing request budget', async () => {
  const sources = Array.from({ length: 5 }, (_, i) => ({
    source: i + 1,
    kind: 'Clinical record',
    passages: ['Record line. '.repeat(84).slice(0, 1080)],
  }))
  const stop = new Error('verified request')
  await assert.rejects(
    generatePracticeReflection(
      sources,
      async ({ messages, responseFormat }) => {
        assert.ok(JSON.stringify({ messages, responseFormat }).length <= 12000)
        throw stop
      },
    ),
    stop,
  )
})

test('remove duplicate sentences without removing a qualification', () => {
  assert.equal(
    distinctSentences(
      'You paused. You paused.',
      'You paused. They added a qualification.',
    ),
    'You paused. They added a qualification.',
  )
})

test('do not presume a pause or tone in Daniel’s last exchange', () => {
  const last = [{ passages: [roleText(daniel.at(-1).text)] }]
  assert.ok(unsupportedCue('Recall your pause before asking.', last))
  assert.ok(unsupportedCue('What about their tone?', last))
  assert.ok(unsupportedCue('Did you notice yourself leaning in?', last))
  assert.ok(!unsupportedCue('Where was your attention?', last))
  assert.ok(
    !unsupportedCue('What happened in the silence?', [
      { passages: ['Client: I wanted to fill that silence.'] },
    ]),
  )
})

test('retain a shared possibility with a counterpoint, never a verdict', () => {
  const reflection = 'You asked about size.'
  const together =
    'Could a precise answer invite you to start measuring together?'
  const difference = 'They also chose the activity themselves.'
  assert.equal(
    combineReflection({ reflection, together, difference }),
    [reflection, together, difference].join(' '),
  )
  for (const q of [
    'You both avoid uncertainty.',
    'Could you be unconsciously avoiding silence?',
    'Are you both avoiding this?',
  ]) {
    assert.equal(
      combineReflection({ reflection, together: q, difference }),
      reflection,
    )
  }
  assert.equal(combineReflection({ reflection, together }), reflection)
})

test('keep the qualified question and omit appended speculation', () => {
  const question = 'Could their answer invite you to keep planning together?'
  const reflection = 'You offered a choice.'
  const difference = 'They named their own idea.'
  assert.equal(
    combineReflection({
      reflection,
      together: question + ' That must be the reason.',
      difference,
    }),
    [reflection, question, difference].join(' '),
  )
})

test('keep therapist wording out of attributed client quotations', () => {
  const pair = {
    client: 'A coffee. Twenty minutes, maybe.',
    therapist: 'Without making this an ordeal?',
  }
  assert.equal(
    verifiedPersonalQuote(
      "Where did your attention go when they said, 'without making this an ordeal'?",
      pair,
    ),
    false,
  )
  assert.equal(
    verifiedPersonalQuote(
      "Where did your attention go when they said, 'Twenty minutes, maybe'?",
      pair,
    ),
    true,
  )
})
