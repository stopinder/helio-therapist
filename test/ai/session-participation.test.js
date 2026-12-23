import test from 'node:test'
import assert from 'node:assert/strict'
import {sessionSpeakers} from '../../src/lib/sessionSpeakers.js'
import {feedbackRoles,exchanges} from '../../api/_lib/practice-feedback.js'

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
