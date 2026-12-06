import {describe,it,expect,vi} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import {ref} from 'vue'
import CurrentCareFocus from './CurrentCareFocus.vue'
const mocks=vi.hoisted(()=>({list:vi.fn()}))
vi.mock('../../lib/clientCare.js',()=>({listClientCareItems:mocks.list,createClientCareItem:vi.fn()}))
vi.mock('../../lib/clients.js',()=>({updateClientFocus:vi.fn()}))
vi.mock('../../composables/useWhisperDictation.js',()=>({appendDictation:vi.fn(),useWhisperDictation:()=>({busy:ref(false),recording:ref(false),transcribing:ref(false),error:ref('')})}))
describe('longitudinal Therapy Focus overview',()=>{
 it('leads with a saved priority and keeps the briefing short',async()=>{
  const items=['trying','trying','current_focus','shared_understanding','change_noticed'].map((kind,i)=>({id:String(i),kind,status:'current',body:`Clinical ${kind}`}))
  items[3].evidence={priority:true,sources:[]}
  mocks.list.mockResolvedValue(items)
  const w=mount(CurrentCareFocus,{props:{client:{id:'a'}},global:{stubs:{WhisperMicButton:true}}})
  await flushPromises()
  expect(w.findAll('article')).toHaveLength(3)
  expect(w.get('article').text()).toContain('Priority for next session')
  expect(w.get('article').text()).toContain('Clinical shared_understanding')
  expect(w.text()).not.toContain('No dated history review')
 })
 it('does not present a loading failure as an empty clinical record',async()=>{
  mocks.list.mockRejectedValue(new Error('offline'))
  const w=mount(CurrentCareFocus,{props:{client:{id:'a'}},global:{stubs:{WhisperMicButton:true}}})
  await flushPromises()
  expect(w.get('[role="alert"]').text()).toContain('could not be loaded')
  expect(w.text()).not.toContain('No Therapy Focus has been established')
 })
})
