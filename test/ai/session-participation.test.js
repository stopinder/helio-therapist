import test from 'node:test'
import assert from 'node:assert/strict'
import {sessionSpeakers} from '../../src/lib/sessionSpeakers.js'
import {analyseSession,feedback,feedbackRoles,exchanges,substantialExchanges} from '../../api/_lib/practice-feedback.js'

const state={sessionType:'individual',speakers:[
  {label:'Alex',suggestion:'Therapist'}, {label:'Unknown'}, {label:'Speaker 1'},
  {label:'Speaker 3'}, {label:'Speaker 4'}, {label:'Speaker 5'}
]}
const row={original_transcript:'Speaker 1: Before\nUnknown: still before\nAlex: Response\nSpeaker 4: After\nSpeaker 5: still after'}
test('individual fragments combine into one exchange without changing verified roles',()=>{
  const saved={}
  const roles=feedbackRoles(row,saved,[],state)
  assert.deepEqual(saved,{})
  const [e]=exchanges(row.original_transcript,roles,'',true)
  assert.equal(e.before,'Before still before')
  assert.equal(e.after,'After still after')
  assert.equal(e.response,'Response')
})
test('unclassified sessions ask once unless two distinct participants are established',()=>{
  const unknown={...state,sessionType:null}
  assert.throws(()=>feedbackRoles(row,{},[],unknown),e=>e.request?.canChoose===true)
  assert.equal(sessionSpeakers({...unknown,participantCount:2,speakers:state.speakers.slice(0,2)}).roles.Unknown,'Client')
})
test('extra participants or names prevent automatic consolidation',()=>{
  for(const s of [{...state,participantCount:3},{...state,speakers:[...state.speakers,{label:'Interpreter'}]},
    {...state,speakers:state.speakers.slice(1)}]){
    assert.equal(sessionSpeakers(s).individual,false)
  }
})
test('couples and group labels stay separate and unresolved roles stay unknown',()=>{
  for(const sessionType of ['couples','group']){
    const s={...state,sessionType}
    assert.equal(sessionSpeakers(s).roles.Unknown,undefined)
    const [e]=exchanges('A: Before\nT: Reply\nB: After',{A:'Client',T:'Therapist',B:'Client'})
    assert.equal(e.differentLabels,true)
  }
})
test('preserve excluded turns as breaks and verified therapist aliases',()=>{
  const {roles}=sessionSpeakers(state,{Unknown:'Exclude','Speaker 3':'Therapist'})
  assert.equal(roles['Speaker 3'],'Therapist')
  assert.equal(roles.Unknown,'Exclude')
  assert.throws(()=>exchanges(row.original_transcript,roles,'',true),{code:'FEEDBACK_EXCHANGES'})
})

test('an anonymous list continuation cannot be used as evidence of client engagement',()=>{
  const text=['Speaker 1: I am unsure what to make of it.',
    'Alex: There are three categories. One is firefighters.',
    'Unknown: And managers.',
    'Alex: Um, and we have exiles.',
    'Speaker 1: I do not recognise those terms.'].join('\n')
  assert.throws(()=>exchanges(text,sessionSpeakers(state).roles,'',true),{code:'FEEDBACK_EXCHANGES'})
})
test('keep extended replies but filter brief assent and filler',()=>{
  const text=['Speaker 1: It was hard for me to speak.',
    'Alex: How is it saying that here?',
    'Speaker 1: I expected a different response from you.',
    'Alex: What kind of response was that?',
    'Speaker 1: Mm-hmm, yeah, okay, I suppose so.'].join('\n')
  const rows=substantialExchanges(exchanges(text,sessionSpeakers(state).roles,'',true))
  assert.equal(rows.length,1)
  assert.equal(rows[0].after,'I expected a different response from you.')
})
test('a short verified correction remains in the source but cannot anchor a formulation alone',()=>{
  const text='Speaker 1: It is a different experience now.\nAlex: Is that about fear?\nUnknown: No, anger.\nAlex: Anger matters to you.'
  const verified={Unknown:'Client'}
  const turns=exchanges(text,sessionSpeakers(state,verified).roles,'',true,verified)
  assert.equal(turns[0].after,'No, anger.')
  assert.throws(()=>substantialExchanges(turns),{code:'FEEDBACK_EXCHANGES'})
})

test('skip mixed fragments and keep a specific enquiry even when generation fails',async()=>{
  const text=['Speaker 1: I do not see it that way.',
    'Alex: Is that the whole story? We are.',
    'Speaker 1: What I mean, we all do.',
    'Alex: Can we return to the silence?',
    'Speaker 1: I was afraid of the silence between us.'].join('\n')
  const src=analyseSession(text,sessionSpeakers(state).roles,'',true)
  assert.deepEqual(src.exchanges.map(x=>x.line),[4])
  assert.ok(src.context.flat().includes('afraid'))
  const review=await feedback([src],async()=>({completion:{choices:[{message:{content:'{}'}}]}}),'test')
  assert.equal(review.fallback,true)
  assert.match(review.question,/return to the silence/)
  assert.match(review.question,/afraid/)
})
test('consider long turns for context and select across the meeting',()=>{
  const text=Array.from({length:9},(_,i)=>[
    'Speaker 1: '+(i===0?'I was ashamed. '.repeat(130):'I remember the silence at home.'),
    'Alex: What comes to mind now '+i+'?',
    'Speaker 1: I felt very alone that day '+i+'.'
  ].join('\n')).join('\n')
  const src=analyseSession(text,sessionSpeakers(state).roles,'',true)
  assert.ok(src.context[0].includes('ashamed'))
  assert.equal(new Set(src.exchanges.slice(0,3).map(t=>Math.floor((t.line-1)/9))).size,3)
})

test('do not treat scheduling or an unverified interview question as client reflection',()=>{
  const text=['Speaker 1: I remember my first day.',
    'Alex: How has work been since?',
    'Speaker 1: How long have you been working there?',
    'Alex: See you next week.',
    'Speaker 1: Okay perfect thanks see you later.'].join('\n')
  assert.throws(()=>analyseSession(text,sessionSpeakers(state).roles,'',true),{code:'FEEDBACK_EXCHANGES'})
})
