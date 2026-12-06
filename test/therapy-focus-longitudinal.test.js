import test from 'node:test'
import assert from 'node:assert/strict'
import {focusBriefingItems,focusEvidenceLabel} from '../src/lib/therapyFocusOverview.js'
import {validateCareSuggestions,buildCareSuggestionsPrompt} from '../api/_lib/ai-care-suggestions.js'
const sections={current_focus:{},shared_understanding:{},trying:{},change_noticed:{},learning:{}}
test('briefing puts saved priorities first and caps the number of entries',()=>{
 const items=['trying','current_focus','change_noticed','shared_understanding','learning'].map((kind,i)=>({id:String(i),kind,status:'current',body:kind}))
 items[3].evidence={priority:true}
 assert.deepEqual(focusBriefingItems(items).map(item=>item.kind),['shared_understanding','current_focus','trying'])
 assert.deepEqual(focusBriefingItems([]),[])
 assert.match(focusEvidenceLabel(null),/not recorded/)
})
test('history review keeps a new priority and removes repeated saved or proposed wording',()=>{
 const common={kind:'trying',sourceIds:['session:a'],action:'add'}
 const currentCare=[{body:'Existing observation',status:'current'}]
 const suggestions=[
  {...common,body:'Existing observation'},
  {...common,body:'An agreed reminder'},
  {...common,body:'A newly reported severe concern',priority:true},
  {...common,body:'An agreed reminder'}
 ]
 const result=validateCareSuggestions({suggestions},{currentCare,allowedKinds:['trying'],validSourceIds:new Set(['session:a'])})
 assert.deepEqual(result.map(item=>item.body),['A newly reported severe concern','An agreed reminder'])
})
test('history suggestions without sources or with fabricated sources are rejected, not relabelled as supported',()=>{
 const valid={kind:'trying',body:'A possibility',sourceIds:['session:a']}
 const result=validateCareSuggestions({suggestions:[valid,{...valid,sourceIds:[]},{...valid,sourceIds:['session:a','session:other-client']}]},{allowedKinds:['trying'],validSourceIds:new Set(['session:a'])})
 assert.equal(result,null,'A partly invalid review must be reported as a failed review, not silently filtered')
})
test('longitudinal authoring distinguishes agreement, experience, outcome and uncertainty',()=>{
 const prompt=buildCareSuggestionsPrompt({lensConfig:{aiFraming:'General therapy',allowedKinds:Object.keys(sections)},sourceMode:'history'})
 for(const rule of ['chronologically','proposed, agreed, tried','outcome is not recorded','earlier-versus-later','not a future exploration','Do not infer trauma','Leave unsupported sections','session dates'])assert.ok(prompt.includes(rule),rule)
})
