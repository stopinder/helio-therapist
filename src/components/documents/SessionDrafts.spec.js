import {it,expect,vi,beforeEach} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import SessionDrafts from './SessionDrafts.vue'
import {authenticatedFetch} from '../../lib/api.js'
import {listDocumentSourceSessions,createClientDocumentDraft} from '../../lib/clientDocuments.js'
vi.mock('../../lib/documentProfile.js',()=>({getDocumentProfile:async()=>({fullName:'Alex Example'})}))
vi.mock('../../lib/clientDocuments.js',()=>({listDocumentSourceSessions:vi.fn(),createClientDocumentDraft:vi.fn()}))
vi.mock('../../lib/api.js',()=>({authenticatedFetch:vi.fn()}))
const session={id:'s',version:3,notes:'Sensitive example',occurredAt:'2026-11-01T10:00:00Z'}
beforeEach(()=>{
  vi.resetAllMocks()
  listDocumentSourceSessions.mockResolvedValue([session])
  authenticatedFetch.mockResolvedValue({ok:true,json:async()=>({body:'A draft'})})
})
async function setup(){
  const w=mount(SessionDrafts,{props:{client:{id:'client',display_name:'Test'},anchorId:'s'}})
  await flushPromises()
  await w.get('textarea').setValue('Reviewed excerpt')
  for(const field of w.findAll('input').slice(0,2))await field.setValue(true)
  await w.get('button').trigger('click')
  await flushPromises()
  return w
}
it('sends reviewed text, keeps successes after a failure, and saves only a chosen draft',async()=>{
  authenticatedFetch.mockResolvedValueOnce({ok:false,status:503,json:async()=>({})})
  const w=await setup()
  expect(authenticatedFetch).toHaveBeenCalledTimes(2)
  expect(w.text()).toContain('Could not generate')
  expect(authenticatedFetch.mock.calls[0][1].body).not.toContain('Sensitive example')
  expect(createClientDocumentDraft).not.toHaveBeenCalled()
  await w.get('textarea').setValue('Edited draft')
  await w.findAll('button').find(b=>b.text()==='Save draft').trigger('click')
  await flushPromises()
  expect(createClientDocumentDraft).toHaveBeenCalledTimes(1)
  expect(createClientDocumentDraft.mock.calls[0][0]).toMatchObject({client:{id:'client'},content:{body:'Edited draft'},sourceManifest:[{id:'s',version:3}]})
  await w.findAll('button').find(b=>b.text().includes('Retry')).trigger('click')
  await flushPromises()
  expect(authenticatedFetch).toHaveBeenCalledTimes(3)
  expect(w.text()).toContain('Saved to client documents')
})
it('prevents saving if the session moved or changed',async()=>{
  const w=await setup()
  listDocumentSourceSessions.mockResolvedValue([])
  await w.get('button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('session changed')
  expect(createClientDocumentDraft).not.toHaveBeenCalled()
})
it('stops issuing requests when an AI allowance has been reached',async()=>{
  authenticatedFetch.mockResolvedValueOnce({ok:false,status:429,json:async()=>({})})
  const w=await setup()
  expect(authenticatedFetch).toHaveBeenCalledTimes(1)
  expect(w.text()).toContain('Not attempted')
})
