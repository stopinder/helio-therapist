import test from 'node:test'
import assert from 'node:assert/strict'
import { analyseWriting, reviewJournal, journalVersion } from '../api/_lib/journal-patterns.js'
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
  alternative: 'Entry 2 · “I offered a list.” Limit. Rival?',
  question: 'What happens?',
  evidence: [
    { entry: 1, quote: 'I felt my shoulders lift.' },
    { entry: 2, quote: 'I offered a list.' },
  ],
}
const indexed = {...pattern, alternative:{source:"2.1",limit:"Limit.",rival:"Rival?"}, evidence:{entry1:1,entry2:1,entry3:0,entry4:0,entry5:0}}
const generate = (patterns) => async (req) => {
  assert.equal(req.maxRetries, 0)
  assert.deepEqual(
    JSON.parse(req.messages[1].content),
    writing.map((text, i) => ({ entry: i + 1, passages: text.split(/(?<=[.!?])\s+/).map((v,i)=>(i+1)+'. '+v) })),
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
      await reviewJournal({ ...fixture(), generate: generate(patterns.length ? [indexed] : []) }),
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
        generate: generate([{ ...indexed, ...change }]),
      }),
      { status: 502 },
    )
})

test('passage indices must resolve to two distinct reviewed entries', async () => {
  for (const entry2 of [0, 999, 1.5, '1'])
    await assert.rejects(reviewJournal({...fixture(),generate:generate([
      {...indexed,evidence:{...indexed.evidence,entry2}}
    ])}),{status:502})
})
test('relief must be present in the selected material, not borrowed from later entries', async () => {
  const mock = async () => ({completion:{choices:[{message:{content:JSON.stringify({
    patterns:[{...indexed,reading:'You felt relief.'}]
  })}}]}})
  await assert.rejects(analyseWriting(writing.slice(0,3),mock),{status:502})
  assert.equal((await analyseWriting(writing,mock)).patterns.length,1)
})
test('full allowance still fits with two to five entries', async () => {
  for (let n=2;n<=5;n++) {
    const texts=Array.from({length:n},(_,i)=>i+'x'.repeat(Math.floor(7000/n)-1))
    await analyseWriting(texts, async () => ({completion:{choices:[{message:{content:'{"patterns":[]}'}}]}}))
  }
})

test('sample headers cannot be cited, when numbered excerpts are used', async () => {
  const texts = writing.map(t=>'Fictional sample · Demo\n'+t)
  const result = await analyseWriting(texts,generate([indexed]))
  assert.deepEqual(result.patterns[0].evidence,pattern.evidence)
})

test('counter-reading uses a real passage or explicitly reports insufficient evidence', async () => {
  const run = alternative => reviewJournal({...fixture(),generate:generate([{...indexed,alternative}])})
  const result = await run({source:'none',limit:'',rival:''})
  assert.match(result.patterns[0].alternative,/not give enough evidence/)
  for(const change of [{source:'2.99'}, {limit:pattern.reading}, {rival:pattern.evidence[0].quote}])
    await assert.rejects(run({...indexed.alternative,...change}),{status:502})
})

test('two references to relief in one entry cannot establish a recurring feeling',async()=>{
  const mock=async()=>({completion:{choices:[{message:{content:JSON.stringify({
    patterns:[{...indexed,reading:'You often feel relief when a plan emerges.'}]
  })}}]}})
  const texts=[...writing]
  texts[4]+=' I felt relief.'
  await assert.rejects(analyseWriting(texts,mock),{status:502})
  texts[2]+=' I felt relief.'
  assert.equal((await analyseWriting(texts,mock)).patterns.length,1)
})
test('restating the initial claim as a question is withheld',async()=>{
  const reading='You made a suggestion early.'
  const output=await reviewJournal({...fixture(),generate:generate([{...indexed,reading,
    alternative:{...indexed.alternative,rival:'You made a suggestion early?'}}])})
  assert.match(output.patterns[0].alternative,/not give enough evidence/)
})
