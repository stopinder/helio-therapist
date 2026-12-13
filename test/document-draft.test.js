import test from 'node:test'
import assert from 'node:assert/strict'
import handler, {draftInput} from '../api/ai/document-draft.js'
const request={title:'GP letter',notes:'Reviewed excerpt',instruction:'Short letter'}
test('the AI payload excludes identifiers, unselected sources and unrelated fields',()=>{
  assert.deepEqual(draftInput({...request,clientId:'hidden',clientName:'hidden',reflection:'hidden',rawTranscript:'hidden'}),request)
})
test('rejects empty or oversized notes and source review notices',()=>{
  for(const notes of [' ', 'a'.repeat(16001), 'Please confirm which client this belongs to']) {
    assert.equal(draftInput({...request,notes}),null)
  }
})
test('draft route accepts POST only and prevents caching',async()=>{
  const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},end(){}}
  await handler({method:'GET'},res)
  assert.equal(res.code,405)
  assert.equal(res['Cache-Control'],'no-store')
})
