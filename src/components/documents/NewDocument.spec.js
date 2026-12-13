import {it,expect,vi,beforeEach} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import NewDocument from './NewDocument.vue'
import DocumentLibrary from './DocumentLibrary.vue'
import DraftAssistant from './DraftAssistant.vue'
import {authenticatedFetch} from '../../lib/api.js'
import {checkSummarySourceSafety} from '../../lib/clientDocuments.js'

const client={id:'c',display_name:'Fictional client'}
vi.mock('vue-router',()=>({useRouter:()=>({})}))
vi.mock('../../lib/clients.js',()=>({listClients:async()=>[client]}))
vi.mock('../../lib/documents.js',()=>({listDocuments:async()=>[]}))
vi.mock('../../lib/api.js',()=>({authenticatedFetch:vi.fn()}))
vi.mock('../../lib/clientDocuments.js',()=>({
  checkSummarySourceSafety:vi.fn(),summaryDocumentKind:()=> 'across',
  listClientDocuments:async()=>[{id:'record',clientId:'c',status:'completed',content:{body:'Private record'}}]
}))
vi.mock('../workspace/ClientDocumentComposer.vue',()=>({default:{props:['client','initialDocumentType','starter'],template:'<div>{{client.display_name}} {{initialDocumentType}} {{starter.title}}</div>'}}))
beforeEach(()=>{
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal=vi.fn()
  HTMLDialogElement.prototype.close=vi.fn()
})
const click=async(w,text)=>{
  await w.findAll('button').find(b=>(b.attributes("aria-label") || b.text())===text).trigger('click')
  await flushPromises()
}
it('requires a client for letters and opens a populated editor',async()=>{
  const w=mount(NewDocument,{props:{documents:[]}})
  await flushPromises()
  await click(w,'GP letter')
  expect(w.find('.button-primary').attributes('disabled')).toBeDefined()
  await w.find('select').setValue('c')
  await click(w,'Open editor')
  expect(w.text()).toContain('Fictional client care_letter GP letter')
  expect(w.emitted('practice')).toBeFalsy()
})
it('keeps records out of the default table and custom templates separate',async()=>{
  const w=mount(DocumentLibrary,{props:{documents:[
    {id:'1',scope:'practice',title:'Practice letter',status:'draft'},
    {id:'2',scope:'client',clientId:'c',clientName:'Fictional',title:'Clinical letter',status:'draft'},
    {id:'3',scope:'practice',title:'My form',content:{isTemplate:true,body:'Template text'}}]}})
  expect(w.text()).toContain('Practice letter')
  expect(w.text()).not.toMatch(/Clinical letter|My form/)
  await click(w,'All')
  expect(w.text()).not.toContain('Clinical letter')
  await w.get('input').setValue('Fictional')
  await click(w,'Clinical letter')
  expect(w.emitted('edit')[0][0].clientId).toBe('c')
  await click(w,'Templates')
  expect(w.text()).toContain('My form')
})
const setup=()=>mount(DraftAssistant,{props:{client,title:'Referral',sessions:[
  {id:'a',notes:'First session'},{id:'b',notes:'Unselected'}]}})
it('sends only reviewed notes and waits for acceptance',async()=>{
  const w=setup()
  await flushPromises()
  await w.get('select').setValue('a')
  await click(w,'Add to notes for review')
  expect(w.get('textarea').element.value).toBe('First session')
  await w.get('textarea').setValue('Edited excerpt')
  authenticatedFetch.mockResolvedValue({ok:true,json:async()=>({body:'New draft'})})
  await click(w,'Generate draft')
  expect(JSON.parse(authenticatedFetch.mock.calls[0][1].body)).toEqual({clientId:'c',notes:'Edited excerpt',instruction:'',title:'Referral'})
  expect(w.emitted('accept')).toBeFalsy()
  await click(w,'Cancel')
  expect(w.emitted('accept')).toBeFalsy()
  expect(w.emitted('close')).toBeTruthy()
})
it('blocks a longitudinal record awaiting source review',async()=>{
  const w=setup()
  await flushPromises()
  checkSummarySourceSafety.mockResolvedValue({safe:false})
  await w.get('select').setValue('record')
  await click(w,'Add to notes for review')
  expect(w.get('textarea').element.value).toBe('')
  expect(w.get('[role=alert]').text()).toContain('Review')
  expect(authenticatedFetch).not.toHaveBeenCalled()
})
