import {describe,it,expect,vi} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import {ref} from 'vue'
import ClientCarePanel from './ClientCarePanel.vue'
const m=vi.hoisted(()=>({refine:vi.fn(),list:vi.fn(),generate:vi.fn(),save:vi.fn()}))
vi.mock('../../lib/clientCare.js',()=>({refineCareSuggestion:m.refine,listClientCareItems:m.list,generateCareSuggestions:m.generate,saveReviewedCareItem:m.save,updateClientCareItem:vi.fn()}))
vi.mock('../../composables/useWhisperDictation.js',()=>({appendDictation:vi.fn(),useWhisperDictation:()=>({busy:ref(false),recording:ref(false),transcribing:ref(false),error:ref('')})}))
const click=async(w,text)=>{await w.findAll('button').find(b=>b.text()===text).trigger('click');await flushPromises()}
describe('history review acceptance',()=>{
 it('saves evidence and coverage with a replacement and does not retry an already-saved item after partial failure',async()=>{
  m.list.mockResolvedValue([{id:'old',kind:'learning',body:'Old',status:'current'}])
  const source={id:'session:a',sessionId:'a',occurredAt:'2026-10-02'}
  const coverage={selectedSessions:1,totalSessions:4,selectedSessionIds:['a'],reviewedAt:'2026-11-14'}
  m.generate.mockResolvedValue({sources:[source],coverage,suggestions:[{id:'one',kind:'learning',body:'New understanding',action:'update',targetItemId:'old',sourceIds:['session:a'],epistemic:'observation',promptVersion:'v2'},{id:'two',kind:'trying',body:'Proposed next step',action:'add',sourceIds:['session:a'],epistemic:'possible_next_step',promptVersion:'v2'}]})
  m.save.mockResolvedValueOnce({id:'new',kind:'learning',body:'New understanding',status:'current'}).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({id:'next',kind:'trying',body:'Proposed next step',status:'current'})
  const w=mount(ClientCarePanel,{props:{clientId:'client'},global:{stubs:{HelpLink:true,WhisperMicButton:true}}})
  await flushPromises();await click(w,'Review with Helios');await click(w,'Review Therapy Focus')
  expect(m.generate.mock.calls[0][0].window).toBe('history')
  expect(w.text()).toContain('1 of 4 recorded sessions')
  await click(w,'Accept');await click(w,'Save selected changes')
  expect(m.save.mock.calls[0][0]).toMatchObject({replacesId:'old',evidence:{sources:[source],coverage}})
  await click(w,'Accept');await click(w,'Save selected changes')
  expect(w.text()).toContain('could not be saved')
  await click(w,'Save selected changes')
  expect(w.text()).toContain('Earlier Therapy Focus')
  expect(m.save.mock.calls.filter(([p])=>p.replacesId==='old')).toHaveLength(1)
 })
})

async function openEditor(){
  vi.clearAllMocks()
  m.list.mockResolvedValue([{id:'old',kind:'learning',body:'Saved',status:'current'}])
  m.generate.mockResolvedValue({sources:[{id:'session:a',sessionId:'a'}],suggestions:[
    {id:'a',kind:'learning',body:'Draft wording',action:'update',targetItemId:'old',sourceIds:['session:a']},
    {id:'b',kind:'trying',body:'Second suggestion',action:'add',sourceIds:['session:a']}
  ]})
  const panel=mount(ClientCarePanel,{props:{clientId:'client'},global:{stubs:{HelpLink:true,WhisperMicButton:true}}})
  await flushPromises()
  await click(panel,'Review with Helios')
  await click(panel,'Review Therapy Focus')
  const card=panel.get('[data-suggestion-id="a"]')
  await click(card,'Edit')
  return {panel,card}
}

it('allows direct editing before acceptance and saves only when requested', async()=>{
  const {panel,card}=await openEditor()
  await card.get('textarea').setValue('My own wording')
  await click(card,'Accept wording')
  expect(m.refine).not.toHaveBeenCalled()
  expect(m.save).not.toHaveBeenCalled()
  m.save.mockResolvedValueOnce({id:'updated',kind:'learning',body:'My own wording'})
  await click(panel,'Save selected changes')
  expect(m.save.mock.calls[0][0]).toMatchObject({body:'My own wording',replacesId:'old',evidence:{sources:[{id:'session:a'}]}})
  expect(panel.text()).toContain('Second suggestion')
})

it('preserves edits on failed regeneration and allows undo and cancellation',async()=>{
  const {panel,card}=await openEditor()
  const [draft,guidance]=card.findAll('textarea')
  await draft.setValue('Edited draft')
  await guidance.setValue('Include the exception')
  m.refine.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({body:'Revision',promptVersion:'v1'})
  await click(card,'Regenerate')
  expect(card.text()).toContain('Could not regenerate')
  expect(draft.element.value).toBe('Edited draft')
  await click(card,'Regenerate')
  expect(m.refine).toHaveBeenCalledWith({clientId:'client',lensId:expect.any(String),body:'Edited draft',guidance:'Include the exception'})
  expect(draft.element.value).toBe('Revision')
  await click(card,'Undo regeneration')
  expect(draft.element.value).toBe('Edited draft')
  await click(card,'Cancel')
  expect(card.text()).toContain('Draft wording')
  expect(panel.text()).toContain('Second suggestion')
  expect(m.save).not.toHaveBeenCalled()
})

it('stages an editable regenerated revision with the original source and replacement target', async()=>{
  const {panel,card}=await openEditor()
  const [draft,guidance]=card.findAll('textarea')
  await guidance.setValue('Keep this tentative')
  m.refine.mockResolvedValueOnce({body:'A possible pattern',promptVersion:'therapy-focus-refine-v1'})
  await click(card,'Regenerate')
  expect(draft.element.value).toBe('A possible pattern')
  await draft.setValue('A possible pattern to explore')
  await click(card,'Accept wording')
  expect(m.save).not.toHaveBeenCalled()
  m.save.mockResolvedValueOnce({id:'updated',kind:'learning',body:'A possible pattern to explore'})
  await click(panel,'Save selected changes')
  expect(m.save).toHaveBeenCalledTimes(1)
  expect(m.save.mock.calls[0][0]).toMatchObject({
    body:'A possible pattern to explore',replacesId:'old',aiPromptVersion:'therapy-focus-refine-v1',
    evidence:{sources:[{id:'session:a'}]}
  })
})

it('compares a new perspective and only replaces the original on explicit save',async()=>{
  vi.clearAllMocks()
  const old={id:'old',body:'Saved focus',kind:'learning',status:'current',provenanceSessionId:'a',evidence:{sources:[{sessionId:'a'}]}}
  m.list.mockResolvedValue([old])
  m.generate.mockResolvedValue({suggestions:[{id:'one',kind:'learning',body:'Possible cycle',savedBody:old.body,action:'update',targetItemId:'old'}]})
  m.save.mockResolvedValue({id:'new',kind:'learning',body:'Possible cycle',status:'current'})
  const w=mount(ClientCarePanel,{props:{clientId:'client',initialLensId:'integrative'},global:{stubs:{HelpLink:true,WhisperMicButton:true}}})
  await flushPromises()
  await w.get('#lens-selector').setValue('gentle_cbt')
  expect(m.generate).not.toHaveBeenCalled()
  await click(w,'Reinterpret using CBT')
  expect(m.generate).toHaveBeenCalledWith({clientId:'client',lensId:'gentle_cbt',sourceMode:'reinterpret'})
  expect(w.text()).toContain(old.body)
  expect(w.text()).toContain('Possible cycle')
  await click(w,'Accept')
  expect(m.save).not.toHaveBeenCalled()
  await click(w,'Save selected changes')
  expect(m.save.mock.calls[0][0]).toMatchObject({replacesId:'old',provenanceSessionId:'a',evidence:{sources:old.evidence.sources,lensId:'gentle_cbt',epistemic:'clinical_inference'}})
  expect(w.text()).toContain('Earlier Therapy Focus')
})
