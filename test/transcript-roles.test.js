import test from 'node:test'
import assert from 'node:assert/strict'
import {verifiedRoles,roleTextForAI,speakerStates,suggestRoles} from '../api/_lib/transcript-roles.js'
import {feedbackRoles,exchanges} from '../api/_lib/practice-feedback.js'

const row={id:'a',session_ref:'s',source_version:'v',original_transcript:'A: Before\n\nB: Is that so?\n\nA: Yes\n\nC: Private'}
const state={session:'s',version:'v',speakers:[{label:'A',verified:'Client'},{label:'B',suggestion:'Therapist'},{label:'C',verified:'Exclude'}]}
test('only verified roles are automatic and unknown labels still require confirmation',()=>{
  const saved=verifiedRoles(state)
  assert.deepEqual(saved,{A:'Client',C:'Exclude'})
  assert.throws(()=>feedbackRoles(row,saved,[],state),e=>e.code==='FEEDBACK_ROLES'&&e.request.speakers.filter(x=>!x.verified).length===1)
  const resolved={...state,speakers:state.speakers.map(s=>({...s,verified:s.verified||s.suggestion}))}
  const roles=feedbackRoles(row,verifiedRoles(resolved),[],resolved)
  assert.equal(exchanges(row.original_transcript,roles)[0].response,'Is that so?')
  const labelled=roleTextForAI(row.original_transcript,roles)
  assert.match(labelled,/Therapist: Is that so/)
  assert.ok(!labelled.includes('Private'))
  assert.match(row.original_transcript,/Private/)
})
test('stale mappings and unconsented AI suggestions stop before use',async()=>{
  await assert.rejects(speakerStates({rpc:async()=>({data:{a:state}})},'user',[{...row,source_version:'new'}]),{status:409})
  await assert.rejects(suggestRoles({},'user',{},()=>assert.fail()),{status:400})
})
